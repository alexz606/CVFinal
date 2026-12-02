// Pure color functions used by the color-science examples (no DOM, no OpenCV).
// Formulas:
//  * sRGB -> XYZ -> CIELAB with D65 white (Xn=0.950456, Zn=1.088754), thresholds 0.008856 / 7.787 / 903.3
//    as in OpenCV's color conversion docs:
//    https://docs.opencv.org/4.13.0/de/d25/imgproc_color_conversions.html#color_convert_rgb_lab
//    (OpenCV's COLOR_RGB2Lab expects sRGB input; COLOR_LRGB2Lab is the linear-RGB variant.)
//  * 8-bit Lab storage: L*255/100, a+128, b+128 (same page)
//  * relative luminance + contrast ratio: WCAG 2.2
//    https://www.w3.org/TR/WCAG22/#dfn-relative-luminance  https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio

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
  // inverse of the RGB->XYZ matrix above
  const R = 3.240479 * X - 1.537150 * Y - 0.498535 * Z;
  const G = -0.969256 * X + 1.875992 * Y + 0.041556 * Z;
  const B = 0.055648 * X - 0.204043 * Y + 1.057311 * Z;
  return [R, G, B].map((v) => clamp255(linearToSrgb(Math.max(0, Math.min(1, v))) * 255));
}

// OpenCV CV_8UC3 Lab <-> true Lab
export const labTo8bit = ([L, a, b]) => [clamp255(L * 255 / 100), clamp255(a + 128), clamp255(b + 128)];
export const lab8bitToLab = ([L8, a8, b8]) => [L8 * 100 / 255, a8 - 128, b8 - 128];

export const deltaE76 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

export function relativeLuminance([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => srgbToLinear(v / 255));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}
export function contrastRatio(c1, c2) {
  const [L1, L2] = [relativeLuminance(c1), relativeLuminance(c2)].sort((x, y) => y - x);
  return (L1 + 0.05) / (L2 + 0.05);
}
// Pick black or white label text for a swatch: whichever contrasts more
export function bestLabelColor(rgb) {
  const onWhite = contrastRatio(rgb, [255, 255, 255]), onBlack = contrastRatio(rgb, [0, 0, 0]);
  return onBlack >= onWhite ? { text: '#000000', ratio: onBlack } : { text: '#ffffff', ratio: onWhite };
}

export const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
export function toHsl([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => v / 255);
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2, d = max - min;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
}

// Merge palette entries closer than `threshold` ΔE76 (share-weighted mean in Lab), largest first
export function mergeNearDuplicates(palette, threshold = 6) {
  const items = palette.map((p) => ({ ...p, lab: rgbToLab(p.rgb) })).sort((a, b) => b.share - a.share);
  const out = [];
  for (const it of items) {
    const hit = out.find((o) => deltaE76(o.lab, it.lab) < threshold);
    if (!hit) { out.push({ ...it }); continue; }
    const w = hit.share + it.share;
    hit.lab = hit.lab.map((v, i) => (v * hit.share + it.lab[i] * it.share) / w);
    hit.share = w;
  }
  return out.map(({ lab, share }) => { const rgb = labToRgb(lab); return { rgb, hex: toHex(rgb), share }; });
}
