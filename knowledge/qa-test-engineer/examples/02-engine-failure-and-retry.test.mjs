// Example 02 — failure injection: block the engine download (as if opencv.js 404s or the network
// drops), assert the user sees the "couldn't start" state with a Retry button, then unblock and
// assert Retry recovers. This is how QA proves the app never hangs on "Loading…".
// Run: node --test 02-engine-failure-and-retry.test.mjs
// Sources: Playwright network docs (page.route / route.abort / unroute — routes also apply to
//          requests from dedicated workers in Chromium), docs/05-troubleshooting-hangs-devtools.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('./fixture-app/', import.meta.url));

test('engine load failure shows a recoverable error, Retry works', async () => {
  const server = await serve(root);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.route('**/engine.js', (route) => route.abort('failed'));   // simulate network failure
    const page = await context.newPage();
    await page.goto(server.url);

    const status = page.getByRole('status');
    await status.filter({ hasText: "Couldn't start the color engine." }).waitFor({ timeout: 10000 });
    console.log('failure reason shown to support:', await status.getAttribute('data-reason'));
    const retry = page.getByRole('button', { name: 'Try again' });
    assert.ok(await retry.isVisible(), 'Retry is offered');

    await context.unroute('**/engine.js');                                      // network is back
    await retry.click();
    await status.filter({ hasText: 'Ready' }).waitFor({ timeout: 10000 });
    assert.equal(await retry.isVisible(), false, 'Retry hidden again once ready');
  } finally {
    await browser.close(); server.close();
  }
});
