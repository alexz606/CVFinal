// Self-check of the harness itself (runs now, needs no app code).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { startServer, launchChromium, collectDiagnostics, SAMPLES, FIXTURES, PUBLIC } from './helpers.mjs';

const SHA = {
  'fruits.jpg': '9c031d80a1c52da5eca790db896baffec6a7e52bf786cdb7bbfca5c7f880e6a1',
  'baboon.jpg': '1a1dd18d78eec44420af3b0b7f08ee3d41c982916cae3ce203d7ff35d754cc0f',
};

test('sample photos match recorded sha256', async () => {
  for (const [f, sha] of Object.entries(SHA)) {
    const h = crypto.createHash('sha256').update(await fs.readFile(path.join(SAMPLES, f))).digest('hex');
    assert.equal(h, sha, f);
  }
});

test('fixtures exist and are < 1 MB', async () => {
  const files = (await fs.readdir(FIXTURES)).filter((f) => f.endsWith('.png'));
  assert.ok(files.length >= 5);
  for (const f of files) assert.ok((await fs.stat(path.join(FIXTURES, f))).size < 1_000_000, f);
});

test('server + chromium + diagnostics: serves samples, flags off-origin requests', async () => {
  const server = await startServer(PUBLIC);
  const browser = await launchChromium();
  try {
    const context = await browser.newContext();
    const d = collectDiagnostics(context, server.origin);
    const page = await context.newPage();
    await page.goto(server.url + 'samples/fruits.jpg');
    assert.deepEqual(d.offOrigin, []);
    await page.evaluate(() => fetch('http://example.invalid/x').catch(() => {}));
    await page.waitForFunction(() => true);
    await new Promise((r) => setTimeout(r, 200)); // allow request event to flush
    assert.ok(d.offOrigin.some((u) => u.includes('example.invalid')), 'off-origin request detected');
  } finally { await browser.close(); await server.close(); }
});
