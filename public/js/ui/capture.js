// Getting a photo in: validation, decoding and the three images saved with an entry.
// Skills image-io-and-camera and web-security-and-privacy: decode with createImageBitmap only; validate type and size.
import { S } from './strings.js';

export const MAX_BYTES = 30 * 1024 * 1024;
export const MAX_SIDE = 2048;
const OK_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

/** Returns 'F1' (type), 'F2' (size) or null. */
export function validate(file) {
  if (!file || !OK_TYPES.has(file.type)) return 'F1';
  if (file.size > MAX_BYTES) return 'F2';
  return null;
}
export const validationText = { F1: S.f1, F2: S.f2, F3: S.f3 };

/** ImageBitmap with EXIF rotation applied and the long side capped (D-008: 2048). Throws if the file can't be decoded. */
export async function decodeBlob(blob, maxSide = MAX_SIDE) {
  let full;
  try { full = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch { full = await createImageBitmap(blob); }
  const long = Math.max(full.width, full.height);
  if (long <= maxSide) return full;
  const f = maxSide / long;
  const out = await createImageBitmap(full, {
    resizeWidth: Math.max(1, Math.round(full.width * f)), resizeHeight: Math.max(1, Math.round(full.height * f)), resizeQuality: 'high',
  });
  full.close();
  return out;
}

const toBlob = (canvas, type, q) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), type, q));

function drawScaled(bitmap, maxSide) {
  const f = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bitmap.width * f)); c.height = Math.max(1, Math.round(bitmap.height * f));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);   // JPEG has no alpha
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  return c;
}

/** The recolored image as PNG (shown at once in the result; also saved). */
export function resultPng(quantized) {
  const rc = document.createElement('canvas');
  rc.width = quantized.width; rc.height = quantized.height;
  rc.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(quantized.data), quantized.width, quantized.height), 0, 0);
  return toBlob(rc, 'image/png');
}

/** Everything savePhotoWithPalette needs, prepared BEFORE the transaction (indexeddb-transactions-and-blobs). */
export async function prepareImages(blob, quantized, resultBlob) {
  const bmp = await decodeBlob(blob, MAX_SIDE);
  try {
    const big = drawScaled(bmp, MAX_SIDE);
    const original = await toBlob(big, 'image/jpeg', 0.9);
    const thumb = await toBlob(drawScaled(bmp, 320), 'image/jpeg', 0.8);
    const result = resultBlob || await resultPng(quantized);
    return { original, thumb, result, width: big.width, height: big.height };
  } finally { bmp.close(); }
}
