// E2E skeletons (pending). Contracts: D-001 C1 (worker protocol, VisionError E1/E2/E3), C4 (db.js, DbError S1/U1/U2),
// C5 copy deck (Wren) for state names/text, C6 layout (public/index.html, public/samples/).
// Each todo gets implemented once Milo's app exists; selectors (roles/names) are UNVERIFIED until then.
// Rule: wait for states (locator.waitFor / waitForFunction), never fixed timeouts.
import { test } from 'node:test';

const todo = (name, why) => test(name, { todo: why || true }, () => {});

todo('engine becomes ready; no console errors and zero off-origin requests (C1 ready, P1 privacy)');
todo('upload three-bands-rgb.png -> palette has 3 colours within dE<3 of #ff0000/#00ff00/#0000ff, shares ~33% each');
todo('upload navy-orange-70-30.png -> navy ~70% sorted first, orange ~30%');
todo('near-duplicates.png -> finalizePalette merges into one colour (C3 mergeDeltaE)');
todo('solid-gray.png with K=6 does not crash, one colour share ~100%');
todo('sample photos fruits.jpg and baboon.jpg load from public/samples and produce a palette');
todo('palette persists across page.reload() (C4 savePhotoWithPalette, listEntries)');
todo('a fresh browser context shows the empty library state (S3)');
todo('delete entry (C4 deleteEntry) -> gone, and still gone after reload');
todo('camera: fake device (--use-fake-device-for-media-stream) -> capture -> palette; permission denied path shows message');
todo('E1: block vendor/opencv/4.13.0/opencv.js via context.route abort -> "Couldn\'t start the color engine" + Try again; unroute + retry -> ready');
todo('E2: stuck job (test hook) -> watchdog terminates and respawns worker; "That took too long" + Try again works');
todo('U1/U2: second tab with higher DB version -> blocked banner "Finish updating"; versionchange -> "A new version is ready"');
todo('DB migration: seed older palette-library versions via page.evaluate, open app, data migrated (once v2 exists)');
todo('S1: stub QuotaExceededError on save -> "Your library is full" with Manage library / Export');
todo('Export then Import round-trips the library (C4 exportLibrary/importLibrary)');
todo('Reset app data (resetAppData) confirms, deletes DB, reports blocked when another tab is open');
todo('50 extractions in a row: worker heap / JS heap flat (no steady growth)');
todo('performance budgets: ready <= 8 s cold / <= 2 s cached; extraction 256 px K=6 <= 300 ms; no main-thread long task > 50 ms');
todo('axe-core scan on every screen/state (empty, processing, result, error, library, sheets) with zero serious/critical violations');
todo('cross-browser: Firefox and WebKit projects run the upload + persistence flow');
