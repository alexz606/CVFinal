// Generates the synthetic PNG fixtures in tests/fixtures/images/ (no dependencies).
// Run: node tests/fixtures/make-fixtures.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'images');
fs.mkdirSync(out, { recursive: true });

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(w, h, pixel) { // pixel(x, y) -> [r, g, b]
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const p = pixel(x, y); raw.set(p, y * (w * 3 + 1) + 1 + x * 3); } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const write = (name, w, h, f) => fs.writeFileSync(path.join(out, name), png(w, h, f));

// 300x200, three vertical bands, 1/3 each: #ff0000, #00ff00, #0000ff
write('three-bands-rgb.png', 300, 200, (x) => (x < 100 ? [255, 0, 0] : x < 200 ? [0, 255, 0] : [0, 0, 255]));
// 400x300, left 70% navy #1d3557, right 30% orange #f77f00
write('navy-orange-70-30.png', 400, 300, (x) => (x < 280 ? [0x1d, 0x35, 0x57] : [0xf7, 0x7f, 0x00]));
// 200x200, four quadrants 25% each: #e63946 #f1faee #a8dadc #457b9d
write('four-quadrants.png', 200, 200, (x, y) => [[0xe6, 0x39, 0x46], [0xf1, 0xfa, 0xee], [0xa8, 0xda, 0xdc], [0x45, 0x7b, 0x9d]][(y < 100 ? 0 : 2) + (x < 100 ? 0 : 1)]);
// 300x200, two near-duplicate reds (dE < 2) 50% each plus nothing else: #c0392b / #c23a2c -> should merge to one colour
write('near-duplicates.png', 300, 200, (x) => (x < 150 ? [0xc0, 0x39, 0x2b] : [0xc2, 0x3a, 0x2c]));
// 128x128 solid mid gray #808080 (degenerate: one real colour, K=6 must not crash)
write('solid-gray.png', 128, 128, () => [128, 128, 128]);
console.log('fixtures written to', out);
