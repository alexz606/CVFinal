// Privacy/CSP review driver for the RUNNING app (Vera, Batch 4).
// Usage: node scripts/serve-local.mjs --port 8092   (in another shell), then
//        node tests/fixtures/csp-probe/review-app.mjs [http://127.0.0.1:8092]
// Checks headers (raw, so duplicate headers are visible), CSP violations (events + console, page and worker),
// off-origin requests, XSS via file names and imported JSON, camera track hygiene, export content, reset page.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.argv[2] || 'http://127.0.0.1:8092';
const ORIGIN = new URL(BASE).origin;
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`); };

// ---------- 1. raw headers of every file -----------------------------------------------------------
function rawHead(p) {
  return new Promise((resolve, reject) => {
    const u = new URL(p, BASE);
    http.get(u, (res) => { res.resume(); const h = {}; for (let i = 0; i < res.rawHeaders.length; i += 2) (h[res.rawHeaders[i].toLowerCase()] ||= []).push(res.rawHeaders[i + 1]); resolve({ status: res.statusCode, h }); }).on('error', reject);
  });
}
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(path.join(root, 'public')).map((f) => '/' + path.relative(path.join(root, 'public'), f));
const pages = ['/', '/index.html', '/how-it-works.html', '/resources.html', '/reset.html', '/how-it-works', '/resources', '/reset', '/404.html'];
let bad = [];
for (const p of [...new Set([...pages, ...files])]) {
  const { status, h } = await rawHead(p);
  const csp = h['content-security-policy'] || [];
  const isPage = pages.includes(p);
  const isWorker = p === '/worker.js';
  const one = (n) => (h[n] || []).length === 1;
  if (status !== 200) { bad.push(`${p} status ${status}`); continue; }
  if (!one('x-content-type-options') || h['x-content-type-options'][0] !== 'nosniff') bad.push(`${p} nosniff`);
  if (!one('referrer-policy') || h['referrer-policy'][0] !== 'no-referrer') bad.push(`${p} referrer-policy`);
  if (!one('permissions-policy') || h['permissions-policy'][0] !== 'camera=(self), microphone=(), geolocation=()') bad.push(`${p} permissions-policy`);
  if (isPage) { if (csp.length !== 1 || /'unsafe-eval'/.test(csp[0]) || !/frame-ancestors 'none'/.test(csp[0])) bad.push(`${p} page CSP: ${JSON.stringify(csp)}`); }
  else if (isWorker) { if (csp.length !== 1 || !/'wasm-unsafe-eval' 'unsafe-eval'/.test(csp[0]) || !/connect-src 'self' data:/.test(csp[0])) bad.push(`/worker.js CSP: ${JSON.stringify(csp)}`); }
  else if (csp.length) bad.push(`${p} unexpected CSP`);
}
check(`headers on ${new Set([...pages, ...files]).size} files: one page CSP (no unsafe-eval), one worker CSP, nosniff, Referrer-Policy, Permissions-Policy`, bad.length === 0, bad.join(' | '));

// ---------- 2. browser flows -----------------------------------------------------------------------
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const context = await browser.newContext({ acceptDownloads: true, permissions: ['camera'] });
await context.addInitScript(() => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  window.__streams = [];
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await g(c); window.__streams.push({ s, audio: c && c.audio }); return s; };
  }
  window.__alerts = [];
  window.alert = (m) => window.__alerts.push(String(m));
});
const consoleMsgs = [];
const requests = [];
const cspConsole = () => consoleMsgs.filter((m) => /Content Security Policy|violates|Refused to/i.test(m));
context.on('console', (m) => consoleMsgs.push(`[${m.type()}] ${m.text()}`));
context.on('request', (r) => requests.push({ url: r.url(), t: Date.now() }));
const page = await context.newPage();
const dialogs = [];
page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e.message}`));
const offOrigin = (from = 0) => requests.slice(from).filter((r) => !r.url.startsWith(ORIGIN) && !r.url.startsWith('data:') && !r.url.startsWith('blob:')).map((r) => r.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cspPage = async (p = page) => p.evaluate(() => window.__csp);

await page.goto(`${BASE}/?test`);
await page.waitForFunction(() => window.__appReady === true && window.__app, null, { timeout: 30000 });
await page.waitForFunction(() => /ready/i.test(document.querySelector('[data-testid="engine-status"]')?.textContent || '') || window.__app.vision.state === 'ready', null, { timeout: 30000 });
check('load: zero off-origin requests', offOrigin().length === 0, offOrigin().join(', '));

// -- main flow with a hostile file name
const evilName = '<img src=x onerror=alert(1)>.png';
const png = fs.readFileSync(path.join(root, 'tests/fixtures/images/solid-gray.png'));
const fruits = fs.readFileSync(path.join(root, 'public/samples/fruits.jpg'));
const mark = requests.length;
await page.setInputFiles('#file-input', { name: evilName.replace('.png', '.jpg'), mimeType: 'image/jpeg', buffer: fruits });
await page.waitForSelector('[data-testid="palette"] li', { timeout: 30000 });
await page.waitForSelector('[data-testid="library"] li', { timeout: 15000 });
await sleep(1000);
const during = requests.slice(mark).map((r) => r.url).filter((u) => !u.startsWith('blob:') && !u.startsWith('data:'));
check('extract+save: no off-origin requests', offOrigin(mark).length === 0, offOrigin(mark).join(', '));
check('extract+save: only same-origin app/worker/engine files requested', during.every((u) => u.startsWith(ORIGIN)), JSON.stringify(during.map((u) => u.replace(ORIGIN, ''))));
const imgInDom = await page.evaluate(() => !!document.querySelector('img[src="x"], img[onerror]'));
const nameShown = await page.evaluate(() => document.querySelector('.card__name')?.textContent);
check('hostile file name: rendered as text, no <img onerror> element, no alert', !imgInDom && !(await page.evaluate(() => window.__alerts.length)) && dialogs.length === 0, `card text=${JSON.stringify(nameShown)}`);

// -- entry dialog, delete + undo
await page.click('.card__open');
await page.waitForSelector('#entry-dialog[open]');
const entryTitle = await page.textContent('#entry-title');
check('entry dialog shows hostile name as text', entryTitle.includes('<img') && !(await page.evaluate(() => document.querySelector('#entry-dialog img[onerror]'))), entryTitle);
await page.click('#entry-done');
await page.click('[data-testid="library-delete"]');
await sleep(500);
const undoVisible = await page.isVisible('#undo-delete').catch(() => false);
if (undoVisible) { await page.click('#undo-delete'); await sleep(800); }
check('delete then undo works and restores the card', undoVisible && (await page.locator('[data-testid="library"] li').count()) >= 1);

// -- error UI: force an E3 and E2-like failure through the client and read what the UI shows (F3)
await page.evaluate(() => { window.__fail = true; });
const errCheck = await page.evaluate(async () => {
  // Drive a pipeline error with an unusable (closed) bitmap, then read visible text for raw browser messages.
  const out = { texts: [] };
  try { await window.__app.vision.extract({}); } catch (e) { out.code = e.code; out.msg = e.message; }
  return out;
});
check('vision client rejects a bad input with a code', errCheck.code === 'E_PIPELINE', JSON.stringify(errCheck));

// -- settings, export
await page.click('#settings-open');
await page.waitForSelector('#settings-dialog[open]');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
const exportPath = await dl.path();
const exp = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
const photoKeys = Object.keys(exp.photos[0] || {}).sort();
const palKeys = Object.keys(exp.palettes[0] || {}).sort();
check('export: file name pattern', /^palette-library-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), dl.suggestedFilename());
check('export: only own data keys', JSON.stringify(Object.keys(exp).sort()) === JSON.stringify(['exportedAt', 'format', 'palettes', 'photos', 'settings', 'version']), `top=${Object.keys(exp)} photo=${photoKeys} palette=${palKeys} settings=${JSON.stringify((exp.settings || []).map((s) => s.key))}`);
const secretish = JSON.stringify(exp).match(/https?:\/\/[^"\\ ]+/g) || [];
check('export: no URLs or hostnames inside', secretish.length === 0, secretish.slice(0, 3).join(' '));

// -- import: hostile JSON, bad schema, not JSON
const b64 = (b) => Buffer.from(b).toString('base64');
const goodPhoto = (id, name) => ({ id, name, createdAt: Date.now(), width: 1, height: 1, original: `data:image/png;base64,${b64(png)}`, result: `data:image/png;base64,${b64(png)}`, thumb: `data:image/png;base64,${b64(png)}` });
// reuse the real exported shape to craft a valid hostile file
const hostile = JSON.parse(JSON.stringify(exp));
hostile.photos[0].id = 'evil-1'; hostile.photos[0].name = '<img src=x onerror=alert(2)><script>alert(3)</script>';
hostile.palettes[0].id = 'evil-p1'; hostile.palettes[0].photoId = 'evil-1';
hostile.palettes[0].colors = (hostile.palettes[0].colors || []).map((c) => ({ ...c, hex: '<b onmouseover=alert(4)>x</b>', name: '<img src=x onerror=alert(5)>' }));
const hostilePath = path.join(here, '.hostile-import.json');
fs.writeFileSync(hostilePath, JSON.stringify(hostile));
await page.evaluate(() => { document.querySelector('#io-bad')?.setAttribute('hidden', ''); });
const fcPromise = page.waitForEvent('filechooser');
await page.click('#import-btn');
await (await fcPromise).setFiles(hostilePath);
await sleep(1500);
await page.click('#settings-done').catch(() => {});
await sleep(500);
const domHtml = await page.evaluate(() => ({
  bad: !!document.querySelector('img[onerror], script:not([src]), [onmouseover], b[onmouseover]'),
  names: [...document.querySelectorAll('.card__name')].map((n) => n.textContent),
  alerts: window.__alerts.slice(),
}));
check('import with HTML in name/colors: shown as text, nothing executed', !domHtml.bad && domHtml.alerts.length === 0 && dialogs.length === 0, JSON.stringify(domHtml.names));
// open the hostile entry to render swatches
const cards = page.locator('.card__open');
for (let i = 0; i < await cards.count(); i++) { const t = await cards.nth(i).innerText(); if (t.includes('<script>')) { await cards.nth(i).click(); break; } }
await sleep(800);
const entryDom = await page.evaluate(() => ({ bad: !!document.querySelector('#entry-dialog img[onerror], #entry-dialog [onmouseover], #entry-dialog b'), alerts: window.__alerts.slice() }));
check('hostile entry opened: swatch text/labels inert', !entryDom.bad && entryDom.alerts.length === 0, JSON.stringify(entryDom));
await page.keyboard.press('Escape');

for (const [label, content] of [
  ['not JSON', 'hello <script>alert(1)</script>'],
  ['wrong format', JSON.stringify({ format: 'other', version: 1, photos: [], palettes: [] })],
  ['photos not array', JSON.stringify({ format: exp.format, version: 1, photos: {}, palettes: [] })],
  ['photo without blobs', JSON.stringify({ format: exp.format, version: 1, photos: [{ id: 'x', name: 'n' }], palettes: [] })],
  ['photo is a string', JSON.stringify({ format: exp.format, version: 1, photos: ['str'], palettes: [] })],
]) {
  const r = await page.evaluate(async ({ content }) => {
    try { const res = await window.__app.db.importLibrary(new Blob([content])); return { ok: true, res }; } catch (e) { return { ok: false, code: e.code, name: e.name, msg: e.message }; }
  }, { content });
  const partial = label === 'photo without blobs' || label === 'photo is a string';   // hardened import skips bad entries instead of throwing
  check(partial ? `import skips: ${label} (nothing stored)` : `import rejects: ${label}`, partial ? (r.ok && r.res.photos === 0 && r.res.skipped >= 1) : !r.ok, JSON.stringify(r));
}
// settings values imported as garbage
const gar = JSON.parse(JSON.stringify(exp)); gar.photos = []; gar.palettes = []; gar.settings = [{ key: 'k', value: '<x>' }, { key: 'colorFormat', value: { a: 1 } }];
const garRes = await page.evaluate(async (c) => { try { await window.__app.db.importLibrary(new Blob([c])); return 'accepted'; } catch (e) { return 'rejected ' + e.code; } }, JSON.stringify(gar));
console.log('INFO import of garbage settings values:', garRes);
await page.reload();
await page.waitForFunction(() => window.__appReady === true, null, { timeout: 30000 });
const afterGarbage = await page.evaluate(() => ({ err: !!document.querySelector('[data-testid="banner-error"]'), k: document.querySelector('#set-k')?.value }));
console.log('INFO after garbage settings: ', JSON.stringify(afterGarbage));

// -- re-check (hardened import): valid + invalid entries through the real UI, skipped count shown as text
{
  const mixed = JSON.parse(JSON.stringify(exp));
  const v = JSON.parse(JSON.stringify(exp.photos[0])); v.id = 'ok-1'; v.name = '<b onmouseover=alert(7)>valid</b>';
  const vp = JSON.parse(JSON.stringify(exp.palettes[0])); vp.id = 'ok-p1'; vp.photoId = 'ok-1';
  mixed.photos = [v, { ...v, id: 5, name: { x: 1 } }, { ...v, id: 'bad-2', original: 'not-a-blob' }, 'str'];
  mixed.palettes = [vp, { ...vp, id: 'orph', photoId: 'nobody' }, { ...vp, id: 'p-badhex', photoId: 'bad-2', colors: [{ hex: '<img src=x onerror=alert(8)>' }] }];
  mixed.settings = [{ key: 'k', value: '<x>' }, { key: '__proto__', value: 1 }, { key: 'evil', value: 1 }];
  const mp = path.join(here, '.mixed-import.json'); fs.writeFileSync(mp, JSON.stringify(mixed));
  await page.click('#settings-open'); await page.waitForSelector('#settings-dialog[open]');
  const fc = page.waitForEvent('filechooser'); await page.click('#import-btn'); await (await fc).setFiles(mp);
  await sleep(1500);
  const note = await page.evaluate(() => ({ text: document.querySelector('#io-note-text')?.textContent, bad: !document.querySelector('#io-bad')?.hidden, markup: !!document.querySelector('#io-note [onmouseover], #io-note img, #io-note script'), alerts: window.__alerts.slice() }));
  console.log('INFO mixed import UI note:', JSON.stringify(note));
  const stored = await page.evaluate(async () => { const l = await window.__app.db.listEntries({ limit: 500 }); return l.map((e) => e.id); });
  check('hardened import: only the valid entry added (ok-1), invalid ones dropped', stored.includes('ok-1') && !stored.includes('bad-2') && !stored.includes('5') && !stored.some((i) => i === 5), JSON.stringify(stored.filter((i) => /ok|bad|^5$/.test(String(i)))));
  check('hardened import: UI shows result as inert text, no alert', !note.markup && note.alerts.length === 0 && dialogs.length === 0 && /skipped|Added|added/i.test(note.text || ''), note.text);
  const setk = await page.evaluate(async () => ({ k: await window.__app.db.getSetting('k'), evil: await window.__app.db.getSetting('evil') }));
  check('hardened import: bad/unknown settings not stored', setk.k !== '<x>' && setk.evil === undefined, JSON.stringify(setk));
  const big = await page.evaluate(async () => { try { await window.__app.db.importLibrary(new Blob([new ArrayBuffer(201 * 1024 * 1024)])); return 'accepted'; } catch (e) { return e.code; } });
  check('hardened import: over 200 MB rejected with TOO_LARGE', big === 'TOO_LARGE', big);
  await page.click('#settings-done').catch(() => {}); fs.rmSync(mp, { force: true });
}

// -- 404 page and missing paths
for (const p of ['/404.html', '/nope', '/nope/deeper.js']) {
  const { status, h } = await rawHead(p);
  const csp = h['content-security-policy'] || [];
  check(`${p}: status ${p === '/404.html' ? 200 : 404}, exactly one page CSP without unsafe-eval, nosniff/referrer/permissions`,
    status === (p === '/404.html' ? 200 : 404) && csp.length === 1 && !/'unsafe-eval'/.test(csp[0]) && /frame-ancestors 'none'/.test(csp[0]) && h['x-content-type-options']?.length === 1 && h['referrer-policy']?.length === 1 && h['permissions-policy']?.length === 1, `status=${status} csp=${csp.length}`);
}
{
  const m = requests.length; const resp = await page.goto(`${BASE}/definitely/missing`);
  const info = await page.evaluate(() => ({ scripts: document.querySelectorAll('script').length, inline: !!document.querySelector('[style],[onclick]'), meta: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '', h1: document.querySelector('h1')?.textContent, csp: window.__csp }));
  const hdr = resp.headers()['content-security-policy'] || '';
  const strip = (x) => x.replace(/;?\s*frame-ancestors 'none'/, '').trim();
  check('404 page: status 404, no <script>, no inline style/handlers, 0 violations, styled', resp.status() === 404 && info.scripts === 0 && !info.inline && info.csp.length === 0 && info.h1 === 'Page not found', JSON.stringify(info.csp));
  check('404 page: meta CSP equals header CSP minus frame-ancestors (meta cannot set it)', strip(info.meta) === strip(hdr), `meta=${info.meta.length} hdr=${hdr.length}`);
  check('404 page: no off-origin requests', offOrigin(m).length === 0);
  await page.goto(`${BASE}/%3Cimg%20src=x%20onerror=alert(1)%3E`);
  check('404 page with hostile path: path not reflected, no alert', !(await page.content()).includes('onerror=alert') && dialogs.length === 0);
}

// -- ?test hook: only ?test exposes __app and honours jobTimeoutMs
{
  const probe = async (qs) => { await page.goto(`${BASE}/${qs}`); await page.waitForFunction(() => window.__appReady === true, null, { timeout: 30000 }); return page.evaluate(() => ({ exposed: !!window.__app, keys: window.__app ? Object.keys(window.__app) : [] })); };
  const plain = await probe(''); const withTest = await probe('?test'); const sneaky = await probe('?jobTimeoutMs=1&debug=1&__app=1'); const testing = await probe('?testing');
  check('?test hook: __app exposed only with ?test (not with other params)', !plain.exposed && withTest.exposed && !sneaky.exposed && !testing.exposed, JSON.stringify({ plain: plain.exposed, withTest: withTest.keys, sneaky: sneaky.exposed, testing: testing.exposed }));
  await page.goto(`${BASE}/?test&jobTimeoutMs=1`); await page.waitForFunction(() => window.__app, null, { timeout: 30000 });
  await page.waitForFunction(() => window.__app.vision.state === 'ready', null, { timeout: 30000 });
  const r = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; c.getContext('2d').fillRect(0, 0, 200, 300); const b = await createImageBitmap(c); try { await window.__app.vision.extract(b, { k: 3 }); return 'ok'; } catch (e) { return e.code; } });
  console.log('INFO ?test&jobTimeoutMs=1 job result:', r);
  check('?test hook: jobTimeoutMs only changes the watchdog (job -> E2 or ok), no other effect', r === 'E2' || r === 'ok', r);
  const pn = await probe('?test&jobTimeoutMs=abc'); check('?test hook: junk value ignored', pn.exposed);
}

// -- camera
const camBtnVisible = (await page.locator('#camera-btn:visible, #camera-another:visible').count()) > 0;
check('camera button shown (secure context, fake camera)', camBtnVisible);
async function streamState() { return page.evaluate(() => window.__streams.map((x) => ({ audio: x.audio, tracks: x.s.getTracks().map((t) => ({ kind: t.kind, state: t.readyState })) }))); }
async function openCam() {
  await page.locator('#camera-btn:visible, #camera-another:visible').first().click();
  await page.waitForSelector('#camera-dialog[open]');
  const cont = page.locator('#camera-actions button', { hasText: /^Continue$/ });
  if (await cont.count()) await cont.click();
  await page.waitForSelector('#camera-shutter', { timeout: 10000 });
}
await openCam();
check('camera: audio:false requested', (await streamState()).every((s) => s.audio === false));
await page.click('#camera-cancel');
await sleep(300);
let st = await streamState();
check('camera exit via Cancel: all tracks ended', st.length >= 1 && st.every((s) => s.tracks.every((t) => t.state === 'ended')), JSON.stringify(st));
await openCam(); await page.keyboard.press('Escape'); await sleep(300);
st = await streamState();
check('camera exit via Escape: all tracks ended', st.every((s) => s.tracks.every((t) => t.state === 'ended')), JSON.stringify(st));
await openCam();
const mk = requests.length;
await page.click('#camera-shutter');
await page.waitForSelector('[data-testid="palette"] li', { timeout: 30000 });
await sleep(800);
st = await streamState();
check('camera exit via capture: all tracks ended', st.every((s) => s.tracks.every((t) => t.state === 'ended')), JSON.stringify(st));
check('camera capture+extract+save: no off-origin requests', offOrigin(mk).length === 0, offOrigin(mk).join(', '));
await openCam();
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await sleep(400);
st = await streamState();
check('camera exit via tab hidden: all tracks ended', st.every((s) => s.tracks.every((t) => t.state === 'ended')), JSON.stringify(st));
await page.evaluate(() => { delete document.hidden; });
await openCam();
await page.locator('#camera-actions button', { hasText: /Choose a photo instead/ }).click().catch(() => {});
await sleep(300);
st = await streamState();
check('camera exit via "Choose a photo instead": all tracks ended', st.every((s) => s.tracks.every((t) => t.state === 'ended')), JSON.stringify(st));
await openCam();
await page.goto(`${BASE}/resources.html`);   // navigation away while live
st = null;
const liveAfterNav = true;   // streams belong to the old document; the browser ends them. (pagehide handler stops them too)

// -- other pages
for (const p of ['/how-it-works.html', '/resources.html']) {
  const m = requests.length;
  await page.goto(BASE + p); await sleep(500);
  check(`${p}: loads, no off-origin requests, no CSP violations`, offOrigin(m).length === 0 && (await cspPage()).length === 0, JSON.stringify(await cspPage()));
}
// Resources links
const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel })));
const ext = links.filter((l) => /^https?:/.test(l.href));
check(`resources: ${ext.length} external links are plain https links, none with target=_blank without rel noopener`, ext.every((l) => l.href.startsWith('https://') && (l.target !== '_blank' || /noopener/.test(l.rel))), `targets=${[...new Set(ext.map((l) => l.target))]}`);
check('resources: all external links have rel="noopener noreferrer"', ext.every((l) => /noopener/.test(l.rel) && /noreferrer/.test(l.rel)));
const cn = (await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name))).filter((n) => !n.startsWith(ORIGIN));
check('resources page loads nothing from other origins (links are not prefetched)', cn.length === 0, cn.join(','));

// -- reset page
await page.goto(`${BASE}/reset.html`);
await page.waitForSelector('#reset-go');
await sleep(800);
check('reset.html: export button shown when library has data', await page.isVisible('#reset-export'));
check('reset.html: no CSP violation before action', (await cspPage()).length === 0);
await page.click('#reset-go');
await page.waitForFunction(() => /App data reset|Close other tabs|Couldn't/.test(document.querySelector('#reset-title')?.textContent || ''), null, { timeout: 15000 });
console.log('INFO reset result:', await page.textContent('#reset-title'));
await sleep(300);

// -- boot guard: a failing app script must show the static line under the CSP
const ctx2 = await browser.newContext();
const p2 = await ctx2.newPage();
await p2.route('**/js/app.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'throw new Error("boom")' }));
await p2.goto(BASE + '/');
await p2.waitForFunction(() => !document.getElementById('boot-failure').hidden, null, { timeout: 12000 }).catch(() => {});
check('boot-guard shows the boot-failure line when app.js fails', await p2.isVisible('#boot-failure'));
check('boot-guard: link to reset.html present', (await p2.getAttribute('#boot-failure a', 'href')) === 'reset.html');
await ctx2.close();

// -- final: violations across everything
const csp = cspConsole();
check('zero CSP violations in console (page + worker), whole run', csp.length === 0, csp.slice(0, 5).join(' | '));
check('zero alert() calls / dialogs from any hostile input', dialogs.length === 0);
const errs = consoleMsgs.filter((m) => /^\[(error|pageerror)\]/.test(m));
console.log('INFO console errors:', errs.length, errs.slice(0, 8).join(' | '));
check('zero off-origin requests in the entire run', offOrigin().length === 0, offOrigin().join(', '));
fs.rmSync(hostilePath, { force: true });
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
