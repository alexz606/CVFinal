// axe-core on all pages (zero serious/critical). Each page is skipped until it exists in public/.
// Home states beyond the first screen (W1, D1, E1, dialogs) are scanned in app.test.mjs once the app exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launchChromium, pageExists, axeSeriousViolations, withAxe, HAS_AXE, AXE_SKIP_NOTE } from './helpers.mjs';

let server, browser;
test.before(async () => { server = await startServer(); browser = await launchChromium(); });
test.after(async () => { await browser?.close(); await server?.close(); });

for (const name of ['index.html', 'how-it-works.html', 'resources.html', 'reset.html']) {
  for (const [label, opts] of [['light', {}], ['dark', { colorScheme: 'dark' }]]) {
    test(`axe: ${name} (${label}) has no serious or critical violations`, { skip: !pageExists(name) ? `${name} not built yet` : !HAS_AXE ? AXE_SKIP_NOTE : false }, async () => {
      const context = await browser.newContext(opts);
      try {
        await withAxe(context);
        const page = await context.newPage();
        await page.goto(server.url + name);
        await page.waitForLoadState('load');
        assert.deepEqual(await axeSeriousViolations(page), []);
      } finally { await context.close(); }
    });
  }
}
