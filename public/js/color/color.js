// Palette finishing (contract C3, docs/decisions.md D-001). Pure ES module: no DOM, no OpenCV.
// Works in the browser and under `node --test`.
// Formulas: OpenCV 4.13.0 color conversions (sRGB -> XYZ D65 -> CIELAB) and WCAG 2.2 contrast.
//   https://docs.opencv.org/4.13.0/de/d25/imgproc_color_conversions.html#color_convert_rgb_lab
//   https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio

// mergeDeltaE default = 8 (CIE76, true Lab with L 0-100).
// Why 8: a just-noticeable difference is about 2.3; k-means with K up to 10 splits one smooth region into
// centers about 2-7 apart (sky gradient, skin, shadows), which a person reads as the same swatch twice.
// Colors a person calls "different at a glance" (navy vs black, 2 greys 15 L apart) are > 12. The skill's ~6
// still leaves visually twin swatches, 12+ merges legitimately different tones, so 8 sits in between.
// The caller can override it (the UI may expose it later).
export const DEFAULT_MERGE_DELTA_E = 8;

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));

export function rgbToLab([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => srgbToLinear(v / 255));
  let X = 0.412453 * R + 0.357580 * G + 0.180423 * B;
  const Y = 0.212671 * R + 0.715160 * G + 0.072169 * B;
  let Z = 0.019334 * R + 0.119193 * G + 0.950227 * B;
  X /= 0.950456; Z /= 1.088754;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const L = Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y;
  return [L, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

export function labToRgb([L, a, b]) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const X = inv(fx) * 0.950456, Y = L > 903.3 * 0.008856 ? fy ** 3 : L / 903.3, Z = inv(fz) * 1.088754;
  const R = 3.240479 * X - 1.537150 * Y - 0.498535 * Z;
  const G = -0.969256 * X + 1.875992 * Y + 0.041556 * Z;
  const B = 0.055648 * X - 0.204043 * Y + 1.057311 * Z;
  return [R, G, B].map((v) => clamp255(linearToSrgb(Math.max(0, Math.min(1, v))) * 255));
}

// OpenCV CV_8UC3 Lab <-> true Lab (L*255/100, a+128, b+128)
export const labTo8bit = ([L, a, b]) => [clamp255(L * 255 / 100), clamp255(a + 128), clamp255(b + 128)];
export const lab8bitToLab = ([L8, a8, b8]) => [L8 * 100 / 255, a8 - 128, b8 - 128];

export const deltaE76 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

export function relativeLuminance([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => srgbToLinear(v / 255));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

export function contrastRatio(rgbA, rgbB) {
  const [hi, lo] = [relativeLuminance(rgbA), relativeLuminance(rgbB)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Black or white label text, whichever contrasts more. Worst case is grey 117 at 4.61:1, so >= 4.5:1 always.
export function bestLabelColor(rgb) {
  const onBlack = contrastRatio(rgb, [0, 0, 0]);
  const onWhite = contrastRatio(rgb, [255, 255, 255]);
  return onBlack >= onWhite
    ? { textColor: '#000000', contrast: onBlack }
    : { textColor: '#ffffff', contrast: onWhite };
}

export function toHsl([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => v / 255);
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2, d = max - min;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [Math.round(h) % 360, Math.round(s * 100), Math.round(l * 100)];
}

const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');

// formatColor(rgb, 'hex' | 'rgb' | 'hsl') -> '#rrggbb' | 'rgb(r g b)' | 'hsl(h s% l%)'
export function formatColor(rgb, format = 'hex') {
  const c = rgb.map(clamp255);
  if (format === 'hex') return toHex(c);
  if (format === 'rgb') return `rgb(${c[0]} ${c[1]} ${c[2]})`;
  if (format === 'hsl') { const [h, s, l] = toHsl(c); return `hsl(${h} ${s}% ${l}%)`; }
  throw new RangeError(`Unknown color format: ${format}`);
}

// Simple English name for colour-blind users: lightness word + hue family, from CIE LCh.
// Names carry lightness and (for neutrals) greyness, so they stay useful when hue is hard to see.
export function colorName(rgbOrLab, isLab = false) {
  const [L, a, b] = isLab ? rgbOrLab : rgbToLab(rgbOrLab);
  const C = Math.hypot(a, b);
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (L >= 96 && C < 6) return 'white';
  if (L <= 8) return 'black';
  if (C < 8) {
    if (L > 85) return 'very light grey';
    if (L > 65) return 'light grey';
    if (L > 35) return 'grey';
    return 'dark grey';
  }
  let hue;
  if (h >= 345 || h < 50) hue = L > 75 ? 'pink' : 'red';
  else if (h < 80) hue = L < 55 ? 'brown' : 'orange';
  else if (h < 115) hue = L < 55 ? 'olive' : 'yellow';
  else if (h < 170) hue = 'green';
  else if (h < 235) hue = 'teal';
  else if (h < 311) hue = 'blue'; // sRGB blue sits at 306 deg
  else if (h < 322) hue = 'purple';
  else hue = L > 75 ? 'pink' : L < 40 ? 'purple' : 'magenta'; // sRGB #800080 / #ff00ff are both 328 deg
  const dim = ['brown', 'olive', 'pink'].includes(hue);
  const light = dim ? '' : L > 75 ? 'light ' : L < 30 ? 'dark ' : '';
  const pale = C < 22 && !dim ? 'pale ' : '';
  const dark = hue === 'brown' && L < 30 ? 'dark ' : '';
  return `${dark}${light || pale}${hue}`.trim();
}

// Merge near-duplicates (Lab distance < mergeDeltaE): share-weighted mean in Lab, shares summed, largest first.
// Greedy, each entry joins the first (largest) cluster whose current centroid is within the threshold.
export function mergeNearDuplicates(raw, mergeDeltaE = DEFAULT_MERGE_DELTA_E) {
  const items = raw
    .map((p) => ({ rgb: p.rgb, lab: p.lab ?? rgbToLab(p.rgb), share: p.share, merged: false }))
    .sort((x, y) => y.share - x.share);
  const out = [];
  for (const it of items) {
    const hit = out.find((o) => deltaE76(o.lab, it.lab) < mergeDeltaE);
    if (!hit) { out.push({ ...it }); continue; }
    const w = hit.share + it.share || 1;
    hit.lab = hit.lab.map((v, i) => (v * hit.share + it.lab[i] * it.share) / w);
    hit.share += it.share;
    hit.merged = true;
  }
  return out.map((o) => {
    if (o.merged) o.rgb = labToRgb(o.lab);
    return { rgb: o.rgb.map(clamp255), lab: o.merged ? o.lab : o.lab, share: o.share };
  });
}

// Drop noise: entries below minShare (blur/antialias edge clusters between two real colours, measured at about
// 0.2-0.8 % on the synthetic fixtures) are removed and their share goes to the nearest kept color, so shares
// still sum to the original total. Never removes the largest entry. minShare 0 disables.
export const DEFAULT_MIN_SHARE = 0.01;
export function dropTinyClusters(items, minShare = DEFAULT_MIN_SHARE) {
  if (!(minShare > 0) || items.length < 2) return items;
  const sorted = [...items].sort((x, y) => y.share - x.share);
  const keep = sorted.filter((p, i) => i === 0 || p.share >= minShare).map((p) => ({ ...p }));
  for (const p of sorted) {
    if (keep.some((k) => k.rgb === p.rgb && k.lab === p.lab)) continue;
    const nearest = keep.reduce((a, b) => (deltaE76(b.lab, p.lab) < deltaE76(a.lab, p.lab) ? b : a));
    nearest.share += p.share;
  }
  return keep.sort((x, y) => y.share - x.share);
}

// finalizePalette(raw, {mergeDeltaE}) -> [{hex, rgb, lab, share, hsl, name, textColor, contrast}]
// raw: [{rgb:[r,g,b], lab?, share}] from C2. Sorted by share desc. Does not mutate raw.
export function finalizePalette(raw, { mergeDeltaE = DEFAULT_MERGE_DELTA_E, minShare = DEFAULT_MIN_SHARE } = {}) {
  return dropTinyClusters(mergeNearDuplicates(raw, mergeDeltaE), minShare).map(({ rgb, lab, share }) => ({
    hex: formatColor(rgb, 'hex'),
    rgb,
    lab,
    share,
    hsl: toHsl(rgb),
    name: colorName(lab, true),
    ...bestLabelColor(rgb),
  }));
}

// Optional display orders; returns a new array. 'share' (default), 'hue', 'lightness' (light to dark).
// Hue order puts neutrals (HSL s < 10 %) last, sorted by lightness.
export function orderPalette(palette, mode = 'share') {
  const copy = [...palette];
  if (mode === 'share') return copy.sort((x, y) => y.share - x.share);
  if (mode === 'lightness') return copy.sort((x, y) => y.lab[0] - x.lab[0]);
  if (mode === 'hue') {
    const neutral = (p) => p.hsl[1] < 10;
    return copy.sort((x, y) => neutral(x) - neutral(y) || (neutral(x) ? y.lab[0] - x.lab[0] : x.hsl[0] - y.hsl[0]));
  }
  throw new RangeError(`Unknown order: ${mode}`);
}

// Whole-number percentages that always add up to 100 (largest-remainder method), in the palette's order.
// Plain Math.round(share*100) gives 99 for fruits (29+22+15+13+12+8) and for fruits K=10.
export function sharePercents(palette) {
  const total = palette.reduce((s, p) => s + p.share, 0) || 1;
  const exact = palette.map((p) => (p.share / total) * 100);
  const pct = exact.map(Math.floor);
  let left = 100 - pct.reduce((a, b) => a + b, 0);
  exact.map((v, i) => [v - pct[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, left).forEach(([, i]) => { pct[i]++; });
  return palette.length ? pct : [];
}
