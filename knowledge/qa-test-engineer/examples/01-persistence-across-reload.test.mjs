// Example 01 — the app's core promise as an E2E test: save -> RELOAD -> still in the library;
// a NEW browser context (like another device / cleared data) starts empty.
// Run: node --test 01-persistence-across-reload.test.mjs
// Sources: Playwright library docs (chromium.launch, newContext, page.reload, locators),
//          Playwright test assertions; MDN IndexedDB (data is per origin and per profile).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('./fixture-app/', import.meta.url));

test('saved palettes survive a reload, but not a fresh profile', async () => {
  const server = await serve(root);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.getByRole('status').filter({ hasText: 'Ready' }).waitFor();     // engine ready first

    await page.getByTestId('save').click();
    await page.getByTestId('save').click();
    // LESSON (this test failed on its first run): the save is async, so count() right after click()
    // saw 1 item. Wait for the expected state instead of sampling it once.
    const library = page.getByRole('list', { name: 'Library' }).getByRole('listitem');
    await library.nth(1).waitFor();
    assert.equal(await library.count(), 2);

    await page.reload();                                                    // the real test
    await page.getByRole('status').filter({ hasText: 'Ready' }).waitFor();
    const items = page.getByRole('list', { name: 'Library' }).getByRole('listitem');
    assert.equal(await items.count(), 2, 'still 2 entries after reload');
    assert.equal(await items.first().textContent(), '#e63946 #1d3557 #f1faee');

    const fresh = await (await browser.newContext()).newPage();              // separate storage
    await fresh.goto(server.url);
    await fresh.getByRole('status').filter({ hasText: 'Ready' }).waitFor();
    assert.equal(await fresh.getByRole('list', { name: 'Library' }).getByRole('listitem').count(), 0, 'new profile is empty');
  } finally {
    await browser.close(); server.close();
  }
});
