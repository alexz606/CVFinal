// Spot-check of palettes AS THE BUILT APP SHOWS THEM (Playwright Chromium against scripts/serve-local.mjs).
// Usage: node scripts/serve-local.mjs --port 8094   then   node tests/fixtures/palette-review/app-check.mjs [raw.txt]
// raw.txt = output of the palette-review harness (index.html); used as the expected raw palettes for K=6.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { finalizePalette, formatColor, contrastRatio, deltaE76, rgbToLab } from '../../../public/js/color/color.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = 'http://localhost:8094/?test';
const rawFile = process.argv[2];
const expectedRaw = {};
if (rawFile) for (const l of fs.readFileSync(rawFile, 'utf8').split('\n')) {
  const m = l.match(/^RAW (\S+) k=(\d+) (.*)$/); if (m) expectedRaw[`${m[1]}|${m[2]}`] = JSON.parse(m[3]);
}
const findings = [];
const bad = (id, msg) => { findings.push(`FAIL ${id}: ${msg}`); console.log(`FAIL ${id}: ${msg}`); };
const note = (msg) => console.log(msg);
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1100, height: 1000 } });
const page = await ctx.newPage();
const probe = await ctx.newPage();     // used only to decode screenshot PNGs
page.on('pageerror', (e) => bad('pageerror', e.message));
await page.goto(BASE);
await page.waitForFunction(() => window.__app && window.__appReady, null, { timeout: 30000 });

async function pixel(buf, x, y) {
  return probe.evaluate(async ([b64, x, y]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); return [...g.getImageData(x, y, 1, 1).data].slice(0, 3);
  }, [buf.toString('base64'), x, y]);
}
async function setK(k) {
  await page.click('[data-testid=settings-open]');
  await page.fill('#set-k', String(k)); await page.press('#set-k', 'Tab');
  await page.keyboard.press('Escape');
}
async function setFormat(f) {
  await page.click('[data-testid=settings-open]');
  await page.locator(`#fmt-${f}`).check({ force: true });
  await page.keyboard.press('Escape');
}
async function readSwatches() {
  return page.$$eval('[data-testid=swatch]', (els) => els.map((b) => {
    const cs = getComputedStyle(b);
    return { hex: b.dataset.hex, name: b.querySelector('.swatch__name').textContent, value: b.querySelector('.swatch__value').textContent,
      share: b.querySelector('.swatch__share').textContent, color: cs.color, label: b.getAttribute('aria-label') };
  }));
}
async function runImage({ label, upload, sample, k }) {
  await page.evaluate(() => { document.querySelector('[data-testid=result]').hidden = true; });
  if (upload) await page.setInputFiles('[data-testid=add-upload]', upload);
  else if (await page.locator(`[data-testid=${sample}]`).isVisible()) await page.click(`[data-testid=${sample}]`);
  else await page.setInputFiles('[data-testid=add-upload]', `public/samples/${label}`);
  await page.waitForSelector('[data-testid=swatch]', { timeout: 40000 });
  await page.waitForTimeout(900);
  const title = await page.textContent('#result-title');
  const sw = await readSwatches();
  const id = `${label} K=${k}`;
  await page.waitForFunction(async () => (await window.__app.db.listEntries()).length > 0, null, { timeout: 10000 });
  const saved = await page.evaluate(async () => { const e = (await window.__app.db.listEntries())[0]; const f = await window.__app.db.getEntry(e.id); return { colors: f.colors, k: f.k }; });
  note(`\n== ${id}: title "${title}", ${sw.length} swatches: ` + sw.map((s) => `${s.hex} ${s.share} ${s.name}`).join(' | '));
  if (!new RegExp(`\\b${sw.length}\\b`).test(title)) bad(id, `heading "${title}" does not carry swatch count ${sw.length}`);
  if (sw.length > k) bad(id, `${sw.length} swatches > K=${k}`);
  const sum = sw.reduce((a, s) => a + parseInt(s.share), 0);
  if (sum !== 100) bad(id, `displayed shares sum to ${sum} % (rounding), values ${sw.map((s) => s.share).join(' ')}`);
  const sh = saved.colors.map((c) => c.share);
  if (sh.some((v, i) => i && v > sh[i - 1])) bad(id, 'saved shares not sorted desc');
  if (Math.abs(sh.reduce((a, b) => a + b, 0) - 1) > 1e-9) bad(id, `saved shares sum ${sh.reduce((a, b) => a + b, 0)}`);
  if (saved.colors.length !== sw.length || saved.colors.some((c, i) => c.hex !== sw[i].hex)) bad(id, 'saved colors differ from shown');
  if (saved.colors.some((c) => c.textColor === undefined || c.name === undefined || !c.hsl)) bad(id, 'saved color missing finished fields');
  if (saved.k !== k) bad(id, `saved k ${saved.k} != ${k}`);
  for (const f of ['hex', 'rgb', 'hsl']) {
    await setFormat(f);
    const now = await readSwatches();
    now.forEach((s, i) => { const want = formatColor(saved.colors[i].rgb, f); if (s.value !== want) bad(id, `format ${f}: shows "${s.value}" want "${want}"`); });
  }
  await setFormat('hex');
  const raw = expectedRaw[`${label}|${k}`];
  if (raw) {
    const want = finalizePalette(raw, { mergeDeltaE: 8, minShare: 0.01 });
    const same = want.length === sw.length && want.every((c, i) => c.hex === sw[i].hex || deltaE76(rgbToLab(hexRgb(c.hex)), rgbToLab(hexRgb(sw[i].hex))) < 2);
    note(`   expected (harness) ${want.length} swatches: ${want.map((c) => c.hex).join(' ')} -> ${same ? 'MATCH' : 'DIFFERENT'}`);
    if (!same) bad(id, `app palette differs from harness finalizePalette: ${want.map((c) => c.hex).join(' ')}`);
  }
  const items = await page.$$('[data-testid=swatch]');
  for (let i = 0; i < items.length; i++) {
    await items[i].scrollIntoViewIfNeeded();
    const png = await items[i].screenshot({ animations: 'disabled' });
    const bb = await items[i].boundingBox(); const bg = await pixel(png, Math.round(bb.width / 2), 16); // away from the rounded corners
    const ink = sw[i].color.match(/\d+/g).slice(0, 3).map(Number);
    const wantInk = saved.colors[i].textColor === '#000000' ? [0, 0, 0] : [255, 255, 255];
    if (ink.join() !== wantInk.join()) bad(id, `swatch ${i} label colour rgb(${ink}) != textColor ${saved.colors[i].textColor}`);
    const cr = contrastRatio(bg, ink);
    const dBg = deltaE76(rgbToLab(bg), rgbToLab(saved.colors[i].rgb));
    if (cr < 4.5) bad(id, `swatch ${i} ${sw[i].hex} rendered bg ${bg} label contrast ${cr.toFixed(2)} < 4.5`);
    if (dBg > 3) bad(id, `swatch ${i} rendered bg ${bg} differs from ${sw[i].hex} by dE ${dBg.toFixed(1)}`);
  }
  const q = await page.evaluate(async () => {
    const img = document.getElementById('result-quant'); await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
    const m = new Map(); for (let i = 0; i < d.length; i += 4) { const k2 = d[i] + ',' + d[i + 1] + ',' + d[i + 2]; m.set(k2, (m.get(k2) || 0) + 1); }
    return { w: c.width, h: c.height, colors: [...m] };
  });
  const pal = saved.colors.map((c) => rgbToLab(c.rgb));
  let far = 0, maxD = 0, total = 0;
  for (const [key, n] of q.colors) { const d = Math.min(...pal.map((l) => deltaE76(l, rgbToLab(key.split(',').map(Number))))); total += n; if (d > 2) far += n; maxD = Math.max(maxD, d); }
  note(`   quantized ${q.w}x${q.h}: ${q.colors.length} distinct colours, ${(100 * far / total).toFixed(1)} % of pixels > dE 2 from every shown swatch (max dE ${maxD.toFixed(1)})`);
  if (far / total > 0.02) bad(id, `${(100 * far / total).toFixed(1)} % of result-image pixels use colours that are not in the shown palette (max dE ${maxD.toFixed(1)})`);
  note('   names: ' + saved.colors.map((c) => `${c.hex}=${c.name}`).join(', '));
  return saved;
}

const FIX = 'tests/fixtures/images/';
await setK(6);
await runImage({ label: 'fruits.jpg', sample: 'sample-fruits', k: 6 });
await runImage({ label: 'baboon.jpg', sample: 'sample-baboon', k: 6 });
for (const f of ['three-bands-rgb', 'navy-orange-70-30', 'four-quadrants', 'near-duplicates', 'solid-gray'])
  await runImage({ label: f + '.png', upload: FIX + f + '.png', k: 6 });
for (const k of [3, 10]) { await setK(k); await runImage({ label: 'fruits.jpg', sample: 'sample-fruits', k }); }
await setK(6);
console.log(`\n${findings.length} findings`);
await browser.close();
process.exit(findings.length ? 1 : 0);
