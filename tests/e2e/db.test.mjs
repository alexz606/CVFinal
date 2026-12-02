// Independent coverage of public/js/db.js (contract C4, D-001) in real Chromium.
// Pages are served from public/; db.js is imported as an ES module from a blank same-origin page.
// Waits are for states (promises/events), never fixed sleeps.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { startServer, launchChromium, FIXTURES, SAMPLES } from './helpers.mjs';

const BLANK = '__blank.html';
let server, browser;

test.before(async () => { server = await startServer(); browser = await launchChromium(); });
test.after(async () => { await browser?.close(); await server?.close(); });

async function newPage(context) {
  const page = await context.newPage();
  await page.route(`**/${BLANK}`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>t</title>' }));
  await page.goto(server.url + BLANK);
  return page;
}
const b64 = async (f) => (await fs.readFile(f)).toString('base64');

test('save then reload: original + result Blobs, name and date persist byte-exact', async () => {
  const context = await browser.newContext();
  const original = await b64(path.join(SAMPLES, 'fruits.jpg'));
  const result = await b64(path.join(FIXTURES, 'three-bands-rgb.png'));
  try {
    const page = await newPage(context);
    const createdAt = 1_700_000_000_123;
    const id = await page.evaluate(async ({ original, result, createdAt }) => {
      const db = await import('/js/db.js');
      const toBlob = (s, type) => new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type });
      return db.savePhotoWithPalette({
        name: 'fruits.jpg', createdAt, width: 512, height: 480,
        original: toBlob(original, 'image/jpeg'), result: toBlob(result, 'image/png'), thumb: toBlob(original, 'image/jpeg'),
        colors: [{ hex: '#ff0000', share: 1 }], k: 6,
      });
    }, { original, result, createdAt });
    await page.reload();
    await page.route(`**/${BLANK}`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>t</title>' }));
    await page.goto(server.url + BLANK);
    const got = await page.evaluate(async (id) => {
      const db = await import('/js/db.js');
      const e = await db.getEntry(id);
      const list = await db.listEntries();
      const toB64 = async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; u.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
      return {
        name: e.name, createdAt: e.createdAt, k: e.k, colors: e.colors, w: e.width,
        origType: e.original.type, origB64: await toB64(e.original), resType: e.result.type, resB64: await toB64(e.result),
        list: list.map((x) => ({ id: x.id, name: x.name, hasBlobThumb: x.thumb instanceof Blob, hasOriginal: 'original' in x })),
      };
    }, id);
    assert.equal(got.name, 'fruits.jpg');
    assert.equal(got.createdAt, createdAt);
    assert.equal(got.k, 6);
    assert.deepEqual(got.colors, [{ hex: '#ff0000', share: 1 }]);
    assert.equal(got.origType, 'image/jpeg');
    assert.equal(got.resType, 'image/png');
    assert.equal(got.origB64, original);
    assert.equal(got.resB64, result);
    assert.deepEqual(got.list, [{ id, name: 'fruits.jpg', hasBlobThumb: true, hasOriginal: false }]);
  } finally { await context.close(); }
});

test('resetAppData with a polite second connection: resolves and library is empty', async () => {
  const context = await browser.newContext();
  try {
    const a = await newPage(context); const b = await newPage(context);
    const seed = () => import('/js/db.js').then(async (db) => {
      await db.savePhotoWithPalette({ name: 'x', original: new Blob(['o']), result: new Blob(['r']), thumb: new Blob(['t']), colors: [], k: 3 });
      return db.listEntries().then((l) => l.length);
    });
    assert.equal(await a.evaluate(seed), 1);
    await b.evaluate(() => import('/js/db.js').then((db) => db.openDb({ onVersionChange: () => { window.__u2 = true; } })));
    await a.evaluate(() => import('/js/db.js').then((db) => db.resetAppData()));
    assert.equal(await b.evaluate(() => window.__u2 === true), true, 'other tab got versionchange (U2)');
    const n = await a.evaluate(() => import('/js/db.js').then((db) => db.listEntries().then((l) => l.length)));
    assert.equal(n, 0);
  } finally { await context.close(); }
});

test('resetAppData blocked by a stubborn connection: onBlocked(U1) fires, stays pending, resolves after it closes', async () => {
  const context = await browser.newContext();
  try {
    const a = await newPage(context); const b = await newPage(context);
    await b.evaluate(() => new Promise((res, rej) => { // raw connection with NO versionchange handler
      const r = indexedDB.open('palette-library', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => { window.__held = r.result; res(); }; r.onerror = () => rej(r.error);
    }));
    await a.evaluate(() => import('/js/db.js').then((db) => {
      window.__state = { blockedCode: null, done: false };
      window.__reset = db.resetAppData({ onBlocked: (e) => { window.__state.blockedCode = e.code; } }).then(() => { window.__state.done = true; });
    }));
    await a.waitForFunction(() => window.__state.blockedCode !== null);
    assert.equal(await a.evaluate(() => window.__state.blockedCode), 'U1');
    assert.equal(await a.evaluate(() => window.__state.done), false, 'still pending while blocked');
    await b.evaluate(() => window.__held.close());
    await a.evaluate(() => window.__reset);
    assert.equal(await a.evaluate(() => window.__state.done), true);
  } finally { await context.close(); }
});

test('blocked upgrade (U1) then resolves; newer version in another tab gives U2; old code gets VERSION', async () => {
  const context = await browser.newContext();
  try {
    const a = await newPage(context); const b = await newPage(context);
    // U1: B holds v1 stubbornly, A asks for v2.
    await b.evaluate(() => new Promise((res, rej) => {
      const r = indexedDB.open('mig-u1', 1); r.onsuccess = () => { window.__held = r.result; res(); }; r.onerror = () => rej(r.error);
    }));
    await a.evaluate(() => import('/js/db.js').then((db) => {
      window.__s = { code: null, ver: null };
      window.__p = db.openDb({ name: 'mig-u1', version: 2, onBlocked: (e) => { window.__s.code = e.code; } }).then((d) => { window.__s.ver = d.version; d.close(); });
    }));
    await a.waitForFunction(() => window.__s.code !== null);
    assert.equal(await a.evaluate(() => window.__s.code), 'U1');
    assert.equal(await a.evaluate(() => window.__s.ver), null, 'upgrade pending while blocked');
    await b.evaluate(() => window.__held.close());
    await a.evaluate(() => window.__p);
    assert.equal(await a.evaluate(() => window.__s.ver), 2);

    // U2: A holds v2 via db.js (polite), B upgrades to v3 -> A closes and reports U2.
    await a.evaluate(() => import('/js/db.js').then((db) => db.openDb({ name: 'mig-u2', version: 2, onVersionChange: (e) => { window.__u2 = e.code; } })));
    await b.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('mig-u2', 3); r.onsuccess = () => { r.result.close(); res(); }; r.onerror = () => rej(r.error); }));
    assert.equal(await a.evaluate(() => window.__u2), 'U2');

    // VERSION: DB is at v3, code asks for v2.
    const code = await a.evaluate(() => import('/js/db.js').then((db) => db.openDb({ name: 'mig-u2', version: 2 }).then(() => 'opened', (e) => e.code)));
    assert.equal(code, 'VERSION');
  } finally { await context.close(); }
});

// Real quota failure. Quinn's CDP attempt did not stop 3-8 MB writes. One more try: CDP
// Storage.overrideQuotaForOrigin with a quota in BYTES far below the write. If Chromium does not
// enforce it, the test is reported as skipped (stays UNVERIFIED) instead of passing falsely.
test('real quota failure surfaces as DbError S1', async (t) => {
  const context = await browser.newContext();
  try {
    const page = await newPage(context);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: server.origin, quotaSize: 50_000 });
    const out = await page.evaluate(async () => {
      const db = await import('/js/db.js');
      const big = () => new Blob([new Uint8Array(20 * 1024 * 1024).map((_, i) => (i * 2654435761) >>> 24)]);
      try {
        for (let i = 0; i < 3; i++) await db.savePhotoWithPalette({ name: 'big' + i, original: big(), result: big(), thumb: new Blob(['t']), colors: [], k: 3 });
        return { saved: true };
      } catch (e) { return { saved: false, code: e.code, name: e.cause?.name }; }
    });
    if (out.saved) { t.skip('UNVERIFIED: Chromium headless did not enforce the CDP quota override; real S1 not reproduced'); return; }
    assert.equal(out.code, 'S1', JSON.stringify(out));
  } finally { await context.close(); }
});

// ---- regression tests for Quinn's fixes (review 1R-d) and restoreEntry -------------------------

const SEED = `(async () => {
  const db = await import('/js/db.js');
  return db.savePhotoWithPalette({ name: 'seed', createdAt: 5, original: new Blob(['o'], { type: 'image/jpeg' }),
    result: new Blob(['r'], { type: 'image/png' }), thumb: new Blob(['t'], { type: 'image/jpeg' }), colors: [{ hex: '#112233', rgb: [17, 34, 51], share: 1 }], k: 3 });
})()`;

test('regression: resetAppData while a connection is still opening does not hang or leave a connection', async () => {
  const context = await browser.newContext();
  try {
    const page = await newPage(context);
    await page.evaluate(SEED);
    await page.reload(); await page.route(`**/${BLANK}`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>t</title>' })); await page.goto(server.url + BLANK);
    const out = await page.evaluate(async () => {
      const db = await import('/js/db.js');
      const opening = db.openDb();                       // NOT awaited: connection is still opening
      let blocked = false;
      await db.resetAppData({ onBlocked: () => { blocked = true; } });
      await opening.catch(() => {});
      const entries = await db.listEntries();            // reopens a fresh, empty database
      return { blocked, n: entries.length };
    });
    assert.deepEqual(out, { blocked: false, n: 0 });
  } finally { await context.close(); }
});

test('regression: resetAppData works without a prior openDb()', async () => {
  const context = await browser.newContext();
  try {
    const page = await newPage(context);
    await page.evaluate(SEED);
    await page.reload(); await page.route(`**/${BLANK}`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>t</title>' })); await page.goto(server.url + BLANK);
    const n = await page.evaluate(async () => {
      const db = await import('/js/db.js');
      await db.resetAppData();                           // first db.js call in this page
      return (await db.listEntries()).length;
    });
    assert.equal(n, 0);
  } finally { await context.close(); }
});

test('regression: import with a conflicting palette id for the same photo succeeds and keeps one palette', async () => {
  const context = await browser.newContext();
  try {
    const page = await newPage(context);
    await page.evaluate(SEED);
    const out = await page.evaluate(async () => {
      const db = await import('/js/db.js');
      const doc = JSON.parse(await (await db.exportLibrary()).text());
      doc.palettes[0].id = 'other-palette-id';           // same photoId, different palette id -> unique index conflict
      doc.palettes[0].colors = [{ hex: '#abcdef', rgb: [171, 205, 239], share: 1 }];
      const r = await db.importLibrary(new Blob([JSON.stringify(doc)], { type: 'application/json' }));
      const list = await db.listEntries();
      const raw = await new Promise((res, rej) => {
        const q = indexedDB.open('palette-library'); q.onerror = () => rej(q.error);
        q.onsuccess = () => { const c = q.result.transaction('palettes').objectStore('palettes').count(); c.onsuccess = () => { q.result.close(); res(c.result); }; };
      });
      return { r, n: list.length, hex: list[0].colors[0].hex, palettes: raw };
    });
    assert.deepEqual(out, { r: { photos: 1, palettes: 1, skipped: 0 }, n: 1, hex: '#abcdef', palettes: 1 });
  } finally { await context.close(); }
});

test('restoreEntry: delete then restore brings back the same id, Blobs and palette (Undo delete)', async () => {
  const context = await browser.newContext();
  try {
    const page = await newPage(context);
    const id = await page.evaluate(SEED);
    const out = await page.evaluate(async (id) => {
      const db = await import('/js/db.js');
      const entry = await db.getEntry(id);
      await db.deleteEntry(id);
      const gone = (await db.listEntries()).length;
      const back = await db.restoreEntry(entry);
      const again = await db.getEntry(id);
      return { gone, back, name: again.name, colors: again.colors, orig: await again.original.text(), n: (await db.listEntries()).length };
    }, id);
    assert.deepEqual(out, { gone: 0, back: id, name: 'seed', colors: [{ hex: '#112233', rgb: [17, 34, 51], share: 1 }], orig: 'o', n: 1 });
  } finally { await context.close(); }
});
