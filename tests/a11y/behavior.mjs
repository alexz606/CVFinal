// Keyboard-only and behavior audit of the built app (Noor). Usage: node tests/a11y/behavior.mjs [out.json]
// Each check prints PASS / FAIL / INFO with the evidence. No screen reader is involved: announcements are the text
// written to live regions (recorded with timestamps) plus focus changes, which is what a screen reader receives.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HAS_AXE, AXE_SKIP_NOTE } from '../e2e/helpers.mjs';
if (!HAS_AXE) console.log(AXE_SKIP_NOTE);
import { startServer, launchChromium, newPage, waitD1 } from './lib.mjs';

const out = process.argv[2] || path.join(os.tmpdir(), 'behavior.json');
const R = [];
const NOT_PHOTO = path.join(os.tmpdir(), 'not-a-photo.txt');
const log = (id, status, msg, data) => { R.push({ id, status, msg, data }); console.log(`${status.padEnd(5)} ${id}: ${msg}`); if (data !== undefined && status !== 'PASS') console.log('      ', JSON.stringify(data).slice(0, 900)); };
const server = await startServer();
const browser = await launchChromium();
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const active = (page) => ev(page, () => { const e = document.activeElement; return e ? `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${(e.className || '').toString().split(' ')[0]}` : 'null'; });
const logSince = async (page, t) => (await ev(page, () => window.__log)).filter((x) => x.t >= t);
const now = (page) => ev(page, () => Math.round(performance.now()));
const tabTo = async (page, pred, max = 60) => { for (let i = 0; i < max; i++) { await page.keyboard.press('Tab'); if (await ev(page, pred)) return i + 1; } return -1; };

// ------------------------------------------------------------------ K1: main flow, keyboard only
{
  const { context, page } = await newPage(browser, server, 'light');
  await page.waitForSelector('#library-empty:not([hidden])');
  // tab order on H0
  await ev(page, () => document.body.focus());
  const order = [];
  for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); order.push(await ev(page, () => { const e = document.activeElement; return (e.id || e.className || e.tagName) + ':' + (e.getAttribute('aria-label') || e.textContent.trim().slice(0, 24)); })); }
  log('K1.order', 'INFO', 'tab order on H0', order);
  const first = order[0];
  log('K1.skip', /Skip/i.test(first) ? 'PASS' : 'FAIL', `first Tab stop is "${first}"`);
  // focus ring present on every stop
  await ev(page, () => document.body.focus());
  let noRing = [];
  for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); const r = await ev(page, () => { const e = document.activeElement; const c = getComputedStyle(e); return { tag: e.tagName, id: e.id || e.className, outline: c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2, shadow: c.boxShadow !== 'none' }; }); if (!r.outline && r.tag !== 'BODY') noRing.push(r); }
  log('K1.ring', noRing.length ? 'FAIL' : 'PASS', 'focus outline (>=2px) on first 10 tab stops (2.4.7)', noRing);

  // start: sample via keyboard
  await ev(page, () => document.getElementById('sample-fruits').focus());
  const t0 = await now(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('tray').waitFor({ state: 'visible' });
  log('K1.working.focus', 'INFO', 'focus after starting the job: ' + await active(page));
  await waitD1(page);
  await page.waitForTimeout(1800);
  const seq = await logSince(page, t0);
  log('K1.d1.focus', (await active(page)).startsWith('h2#result-title') ? 'PASS' : 'FAIL', 'focus after result: ' + await active(page));
  log('K1.d1.sequence', 'INFO', 'focus + live-region writes from click to result (+1.8 s)', seq.map((x) => `${x.t - t0}ms ${x.kind === 'focus' ? 'FOCUS ' + x.target : x.role.toUpperCase() + '@' + x.where + ': ' + x.text}`));
  const afterFocus = seq.filter((x) => x.kind === 'live' && /Palette ready|Saved/.test(x.text));
  const focusTitle = seq.find((x) => x.kind === 'focus' && x.target.includes('result-title'));
  const d1Double = focusTitle && afterFocus.some((x) => x.t - focusTitle.t < 2500);
  log('K1.d1.single-announcement', d1Double ? 'FAIL' : 'PASS', 'D1: heading focused (carries the count) AND a status written within 2.5 s = double speaking (A2 rule 5)', { focusTitle, afterFocus });
  const heading = await page.locator('#result-title').innerText();
  log('K1.d1.heading', 'INFO', 'heading text: ' + heading);

  // swatch copy
  await tabTo(page, () => document.activeElement.matches('.swatch'));
  const label1 = await page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  const txt1 = await page.evaluate(() => document.activeElement.innerText);
  const tC = await now(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const badgeVisible = await page.evaluate(() => !document.activeElement.querySelector('.badge-copied').hidden);
  const label2 = await page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  const txt2 = await page.evaluate(() => document.activeElement.innerText.replace(/\s+/g, ' '));
  const c = (await logSince(page, tC)).filter((x) => x.kind === 'live');
  log('K1.copy.badge', badgeVisible && label1 === label2 ? 'PASS' : 'FAIL', 'A5: badge shown, accessible name unchanged', { label1, label2, txt1: txt1.replace(/\s+/g, ' '), txt2 });
  log('K1.copy.status', c.length === 1 && /^Copied #/.test(c[0].text) ? 'PASS' : 'FAIL', 'exactly one status write "Copied #hex"', c);
  log('K1.swatch.name', /^[^,]+, #[0-9a-f]{6}, \d+%.*Copy as HEX\.$/.test(label1) ? 'PASS' : 'FAIL', 'swatch name: ' + label1);

  // open entry via keyboard
  await tabTo(page, () => document.activeElement.matches('.card__open'));
  const opener = await active(page);
  const tO = await now(page);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#entry-swatches .swatch');
  await page.waitForTimeout(300);
  log('K1.entry.focus', (await active(page)).startsWith('h2#entry-title') ? 'PASS' : 'FAIL', 'focus in entry dialog: ' + await active(page));
  // trap + inert
  const inside = []; for (let i = 0; i < 16; i++) { await page.keyboard.press('Tab'); inside.push(await ev(page, () => document.activeElement === document.body || !!document.activeElement.closest('dialog'))); }
  log('K1.entry.trap', inside.every(Boolean) ? 'PASS' : 'FAIL', 'Tab never reaches page content behind the modal (16 presses; body/browser chrome allowed)');
  // A1: copy inside dialog writes to the dialog's region
  await ev(page, () => document.querySelector('#entry-swatches .swatch').focus());
  const tD = await now(page);
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const dl = (await logSince(page, tD)).filter((x) => x.kind === 'live');
  log('K1.A1.region', dl.length === 1 && dl[0].where === '#entry-dialog' ? 'PASS' : 'FAIL', 'A1: copy inside the entry dialog is written to the dialog\'s own status region', dl);
  // Esc returns focus
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  log('K1.entry.return', (await active(page)) === opener ? 'PASS' : 'FAIL', `Esc returns focus to opener (${opener}); now ${await active(page)}`);

  // delete + undo by keyboard (A3)
  await tabTo(page, () => document.activeElement.matches('.card__delete'));
  const tX = await now(page);
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  log('K1.delete.focus', (await active(page)).startsWith('button#undo-delete') ? 'PASS' : 'FAIL', 'focus after delete: ' + await active(page));
  const dseq = (await logSince(page, tX));
  log('K1.delete.announce', 'INFO', 'delete sequence', dseq.map((x) => `${x.t - tX}ms ${x.kind === 'focus' ? 'FOCUS ' + x.target : x.role + ': ' + x.text}`));
  await page.waitForTimeout(8000);
  const undoStill = await page.getByTestId('undo-delete').isVisible();
  log('K1.undo.timing', undoStill ? 'PASS' : 'FAIL', 'A3 / 2.2.1: Undo still available 9 s after delete (no timer)');
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  log('K1.undo.restore', (await page.getByTestId('library-item').count()) === 1 ? 'PASS' : 'FAIL', 'Undo restores the entry; focus now ' + await active(page));

  // settings via keyboard
  await ev(page, () => document.getElementById('settings-open').focus());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  log('K1.settings.focus', (await active(page)).startsWith('h2#settings-title') ? 'PASS' : 'FAIL', 'focus in settings: ' + await active(page));
  const sIn = []; for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); sIn.push(await ev(page, () => document.activeElement === document.body || !!document.activeElement.closest('dialog'))); }
  log('K1.settings.trap', sIn.every(Boolean) ? 'PASS' : 'FAIL', 'Tab stays in Settings');
  // radio group arrow keys
  await ev(page, () => document.getElementById('fmt-hex').focus());
  const tF = await now(page);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
  const fmtChecked = await ev(page, () => document.querySelector('input[name=format]:checked').value);
  const fl = (await logSince(page, tF)).filter((x) => x.kind === 'live');
  log('K1.settings.radio', fmtChecked === 'rgb' ? 'PASS' : 'FAIL', 'ArrowRight moves the format radio to RGB; live: ' + JSON.stringify(fl.map((x) => x.where + ':' + x.text)));
  // k input
  await ev(page, () => document.getElementById('set-k').focus());
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200);
  log('K1.settings.k', (await ev(page, () => document.getElementById('set-k').value)) === '7' ? 'PASS' : 'FAIL', 'ArrowUp on the number input raises K to 7');
  // S3 on the real page
  const s3 = await ev(page, () => {
    const lab = (id) => { const l = document.querySelector(`label[for=${id}]`); const c = getComputedStyle(l); return { bg: c.backgroundColor, color: c.color, border: c.border, weight: c.fontWeight, shadow: c.boxShadow }; };
    const inp = getComputedStyle(document.getElementById('set-k'));
    const track = getComputedStyle(document.querySelector('.segmented'));
    return { checked: lab('fmt-rgb'), unchecked: lab('fmt-hex'), trackBg: track.backgroundColor, trackBorder: track.border, kBorder: inp.border, kBg: inp.backgroundColor, tick: getComputedStyle(document.querySelector('label[for=fmt-rgb]'), '::before').content };
  });
  log('K1.S3', 'INFO', 'segmented selected vs unselected, number input border', s3);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  log('K1.settings.return', (await active(page)).startsWith('button#settings-open') ? 'PASS' : 'FAIL', 'Esc returns focus to the Settings button: ' + await active(page));
  log('K1.errors', page.errors.length ? 'FAIL' : 'PASS', 'page errors', page.errors);
  await context.close();
}

// ------------------------------------------------------------------ K2: validation error (F1), engine failure (E1)
{
  const { context, page } = await newPage(browser, server, 'light');
  await page.waitForSelector('#library-empty:not([hidden])');
  fs.writeFileSync(NOT_PHOTO, 'hello');
  const t = await now(page);
  await page.getByTestId('add-upload').setInputFiles(NOT_PHOTO);
  await page.waitForTimeout(900);
  const s = await logSince(page, t);
  const alerts = s.filter((x) => x.kind === 'live' && x.role === 'alert');
  const focusBtn = s.find((x) => x.kind === 'focus' && x.target.includes('add-btn'));
  log('K2.F1', 'INFO', 'F1 sequence', s.map((x) => `${x.t - t}ms ${x.kind === 'focus' ? 'FOCUS ' + x.target : x.role + '@' + x.where + '#' + x.id + ': ' + x.text}`));
  const regions = new Set(alerts.map((a) => a.id || a.where));
  log('K2.F1.double', regions.size > 1 ? 'FAIL' : 'PASS', 'F1 text written to more than one alert region (field-error role=alert AND page alert region)', [...regions]);
  await context.close();
}
{
  const { context, page } = await newPage(browser, server, 'light', { beforeGoto: (p) => p.route('**/opencv.js', (r) => r.abort()) });
  const t = await now(page);
  await page.getByTestId('banner-error').waitFor({ timeout: 40000 }); await page.waitForTimeout(900);
  const s = await logSince(page, 0);
  log('K2.E1', 'INFO', 'E1 sequence', s.filter((x) => x.t > 0).map((x) => `${x.t}ms ${x.kind === 'focus' ? 'FOCUS ' + x.target : x.role + '@' + x.where + ': ' + x.text}`));
  const act = await active(page);
  log('K2.E1.focus', act.startsWith('button#e1-retry') ? 'PASS' : 'FAIL', 'focus on Try again: ' + act);
  const banner = await ev(page, () => { const b = document.querySelector('[data-testid=banner-error]'); return { role: b.getAttribute('role'), inMain: !!b.closest('main'), label: b.getAttribute('aria-label') }; });
  log('K2.E1.banner', banner.inMain ? 'PASS' : 'FAIL', 'banner inside <main> (region rule)', banner);
  // Details disclosure + Escape-less keyboard
  await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
  log('K2.E1.details', (await page.locator('#e1-details').getAttribute('aria-expanded')) === 'true' ? 'PASS' : 'FAIL', 'Details toggles aria-expanded');
  await context.close();
}

// ------------------------------------------------------------------ K3: camera path (denied / none)
{
  const { context, page } = await newPage(browser, server, 'light', { extra: { permissions: [] } });
  await page.waitForSelector('#library-empty:not([hidden])');
  const visible = await page.locator('#camera-btn').isVisible();
  log('K3.camera.button', 'INFO', 'Take photo visible: ' + visible);
  if (visible) {
    await ev(page, () => document.getElementById('camera-btn').focus());
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const a1 = await active(page); const title1 = await page.locator('#camera-title').innerText();
    log('K3.camera.prime', 'INFO', `after Take photo: focus ${a1}, title "${title1}"`);
    await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
    const a2 = await active(page); const title2 = await page.locator('#camera-title').innerText(); const body = await page.locator('#camera-body').innerText();
    const btns = await page.locator('#camera-actions button').allInnerTexts();
    log('K3.camera.error', 'INFO', `error state: "${title2}" / "${body}" focus ${a2}`, btns);
    const titleOrBtn = await ev(page, () => document.activeElement.id === 'camera-title' || /Choose a photo|Try again/.test(document.activeElement.textContent));
    log('K3.camera.focus', titleOrBtn ? 'PASS' : 'FAIL', 'focus on the dialog title (named + described container, rule 1) or a recovery button');
    const regs = (await ev(page, () => window.__log)).filter((x) => x.kind === 'live' && x.where === '#camera-dialog');
    log('K3.camera.announce', 'INFO', 'live writes in camera dialog', regs.map((x) => x.role + ': ' + x.text));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    log('K3.camera.return', (await active(page)).startsWith('button#camera-btn') ? 'PASS' : 'FAIL', 'Esc returns focus to Take photo: ' + await active(page));
    const light = await ev(page, () => !document.getElementById('camera-video').srcObject);
    log('K3.camera.light', light ? 'PASS' : 'FAIL', 'no active stream after Esc');
  }
  await context.close();
}

// ------------------------------------------------------------------ K4: clipboard blocked popover (D6)
{
  const { context, page } = await newPage(browser, server, 'light');
  await context.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) }, configurable: true }); });
  const pg = await context.newPage(); await pg.goto(server.url + '?test'); await pg.waitForFunction(() => window.__appReady);
  await pg.getByTestId('sample-fruits').click(); await waitD1(pg);
  await ev(pg, () => document.querySelector('.swatch').focus()); const tP = await now(pg); await pg.keyboard.press('Enter'); await pg.waitForTimeout(500);
  const a = await ev(pg, () => document.activeElement.className);
  log('K4.D6.focus', /popover__value/.test(a) ? 'PASS' : 'FAIL', 'focus moves to the selected value: ' + a);
  const popRole = await ev(pg, () => { const p = document.querySelector('.popover'); return p ? { text: p.textContent, inLi: !!p.closest('li'), role: p.getAttribute('role') } : null; });
  log('K4.D6.popover', 'INFO', 'popover content', popRole);
  const l = (await ev(pg, () => window.__log)).filter((x) => x.kind === 'live' && x.t >= tP);
  const hint = await ev(pg, () => { const d = document.activeElement.getAttribute('aria-describedby'); const h = d && document.getElementById(d); return h ? h.textContent : ''; });
  log('K4.D6.announce', l.length || /Ctrl\+C/.test(hint) ? 'PASS' : 'FAIL', 'D6: the hint reaches a screen reader (live write or aria-describedby on the focused value)', { live: l.map((x) => x.text), hint });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(250);
  log('K4.D6.esc', (await ev(pg, () => document.activeElement.classList.contains('swatch'))) ? 'PASS' : 'FAIL', 'Esc returns focus to swatch');
  await context.close();
}

// ------------------------------------------------------------------ K5: S1 focus-not-obscured in dialogs at 320x256 and 320x568; S2 text spacing; target size
for (const [w, h] of [[320, 256], [320, 568], [1280, 800]]) {
  const { context, page } = await newPage(browser, server, 'light', { extra: { viewport: { width: w, height: h } } });
  await page.getByTestId('sample-fruits').click(); await waitD1(page);
  for (const which of ['settings', 'entry']) {
    if (which === 'settings') await page.getByTestId('settings-open').click(); else await page.getByTestId('library-item').first().locator('.card__open').click();
    await page.waitForTimeout(500);
    const dlg = which === 'settings' ? '#settings-dialog' : '#entry-dialog';
    let obscured = 0, total = 0, partial = 0; const bad = [];
    const dir = ['Tab', 'Shift+Tab'];
    for (const d of dir) {
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press(d); await page.waitForTimeout(30);
        const r = await ev(page, (sel) => {
          const e = document.activeElement; const dlg = document.querySelector(sel); if (!e || e === dlg || !dlg.contains(e)) return null;
          if (e.closest('.sheet-sticky-top') || e.closest('.sheet-sticky-bottom')) return { skip: true };
          const q = e.getBoundingClientRect(); const top = dlg.querySelector('.sheet-sticky-top'); const bot = dlg.querySelector('.sheet-sticky-bottom');
          const t = top ? top.getBoundingClientRect() : { bottom: -1 }; const b = bot ? bot.getBoundingClientRect() : { top: 1e9 };
          const visTop = Math.max(q.top, t.bottom), visBot = Math.min(q.bottom, b.top);
          const visible = Math.max(0, visBot - visTop);
          return { id: e.id || e.className, hidTop: q.top < t.bottom - 1, hidBot: q.bottom > b.top + 1, hidden: visible <= 0, visiblePx: Math.round(visible), h: Math.round(q.height), windowPx: Math.round(b.top - t.bottom) };
        }, dlg);
        if (r && !r.skip) { total++; if (r.hidden) { obscured++; bad.push(r); } else if (r.hidTop || r.hidBot) partial++; }
      }
    }
    log(`K5.S1.${which}@${w}x${h}`, obscured ? 'FAIL' : 'PASS', `2.4.11: ${obscured}/${total} focused elements ENTIRELY hidden by the sticky header/footer (AA); ${partial} partly covered`, bad.slice(0, 4));
    const hs = await ev(page, (sel) => { const d = document.querySelector(sel); return { overflowX: d.scrollWidth > d.clientWidth, docOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth, scrollPad: getComputedStyle(d).scrollPaddingTop + '/' + getComputedStyle(d).scrollPaddingBottom }; }, dlg);
    log(`K5.reflow.${which}@${w}x${h}`, hs.overflowX || hs.docOverflowX ? 'FAIL' : 'PASS', '1.4.10 no horizontal scroll', hs);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
  await context.close();
}
{
  // S2 text spacing with the Copied badge shown, 88px swatches at 320 and 1280
  for (const w of [320, 1280]) {
    const { context, page } = await newPage(browser, server, 'light', { extra: { viewport: { width: w, height: 800 } } });
    await page.getByTestId('sample-fruits').click(); await waitD1(page);
    await page.evaluate(() => { const sh = new CSSStyleSheet(); sh.replaceSync('*{line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important} p{margin-bottom:2em !important}'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh]; });
    await page.locator('#result-swatches .swatch').first().click();
    await page.waitForTimeout(300);
    const m = await ev(page, () => [...document.querySelectorAll('#result-swatches .swatch')].slice(0, 6).map((s) => {
      const b = s.querySelector('.badge-copied'); const sr = s.getBoundingClientRect();
      const labels = [...s.querySelectorAll('.swatch__name,.swatch__value,.swatch__share')].filter((x) => x.getBoundingClientRect().height > 0 && getComputedStyle(x).display !== 'none');
      const br = b.hidden ? null : b.getBoundingClientRect();
      const ov = br ? labels.map((l) => { const lr = l.getBoundingClientRect(); const x = Math.min(br.right, lr.right) - Math.max(br.left, lr.left); const y = Math.min(br.bottom, lr.bottom) - Math.max(br.top, lr.top); return x > 0 && y > 0 ? Math.round(x * y) : 0; }) : [];
      const clipped = labels.some((l) => l.getBoundingClientRect().right > sr.right + 1 || l.getBoundingClientRect().bottom > sr.bottom + 1);
      return { w: Math.round(sr.width), h: Math.round(sr.height), badge: br ? { w: Math.round(br.width), h: Math.round(br.height), left: Math.round(br.left - sr.left) } : null, overlapAreas: ov, labelOutside: clipped };
    }));
    const bad = m.filter((x) => x.badge && (x.overlapAreas.some((a) => a > 0) || x.labelOutside));
    log(`K5.S2.badge@${w}`, bad.length ? 'FAIL' : 'PASS', '1.4.12: badge/label overlap or clipping with text-spacing overrides', m.slice(0, 2));
    await context.close();
  }
}
{
  // target sizes (2.5.8) on H0, D1, settings
  const { context, page } = await newPage(browser, server, 'light');
  const scan = async (label) => {
    const r = await ev(page, () => [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')].filter((e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && !e.closest('[hidden]') && !e.classList.contains('visually-hidden') && !e.matches('.skip-link,[tabindex="-1"]'); })
      .map((e) => { const r = e.getBoundingClientRect(); return { n: (e.id || e.className || e.tagName) + ':' + (e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20)), w: Math.round(r.width), h: Math.round(r.height), inline: e.tagName === 'A' && getComputedStyle(e).display === 'inline' }; }).filter((x) => (x.w < 24 || x.h < 24) && !x.inline));
    log(`K5.target.${label}`, r.length ? 'FAIL' : 'PASS', '2.5.8 targets smaller than 24x24', r);
    const r44 = await ev(page, () => [...document.querySelectorAll('button,a.btn,input[type=number]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest('[hidden]') && !e.classList.contains('visually-hidden') && (r.width < 44 || r.height < 44); }).map((e) => (e.id || e.className) + ':' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)));
    log(`K5.target44.${label}`, 'INFO', 'below the 44px HIG target', r44);
  };
  await page.waitForSelector('#library-empty:not([hidden])'); await scan('H0');
  await page.getByTestId('sample-fruits').click(); await waitD1(page); await scan('D1');
  await page.getByTestId('settings-open').click(); await page.waitForTimeout(300); await scan('settings');
  await context.close();
}

// ------------------------------------------------------------------ K6: reduced motion, reduced transparency, forced colors, contrast
{
  const { context, page } = await newPage(browser, server, 'reduced', { beforeGoto: (p) => p.route('**/opencv.js', async (r) => { await new Promise((x) => setTimeout(x, 6000)); r.continue().catch(() => {}); }) });
  await page.getByTestId('sample-baboon').click(); await page.getByTestId('tray').waitFor({ state: 'visible' }); await page.waitForTimeout(1500);
  const anims = await ev(page, () => document.getAnimations().filter((a) => a.playState === 'running').map((a) => ({ name: a.animationName || a.transitionProperty, dur: a.effect.getComputedTiming().duration, iter: a.effect.getComputedTiming().iterations, el: (a.effect.target.id || a.effect.target.className || '').toString().slice(0, 30) })).filter((a) => a.iter > 1 || a.dur > 100));
  log('K6.reduced.working', anims.length ? 'FAIL' : 'PASS', 'reduced motion: no looping or long animations in the working tray', anims);
  await context.close();
}
{
  const { context, page } = await newPage(browser, server, 'light');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  await page.getByTestId('sample-fruits').click(); await waitD1(page);
  const g = await ev(page, () => [...document.querySelectorAll('.glass,.glass-thick')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => { const c = getComputedStyle(e); return { el: (e.id || e.className).toString().slice(0, 24), bf: c.backdropFilter, bg: c.backgroundColor }; }));
  const bad = g.filter((x) => !(x.bf === 'none' || /^blur\(0px\)/.test(x.bf)) || /rgba\(.*,\s*0?\.\d+\)$/.test(x.bg));
  log('K6.transparency', bad.length ? 'FAIL' : 'PASS', 'reduced transparency: glass surfaces solid, no backdrop-filter', bad.length ? bad : g.slice(0, 3));
  await context.close();
}
{
  const { context, page } = await newPage(browser, server, 'forced');
  await page.waitForSelector('#library-empty:not([hidden])');
  await page.getByTestId('sample-fruits').click(); await waitD1(page);
  const sw = await ev(page, () => { const s = document.querySelector('.swatch'); const c = getComputedStyle(s); return { bg: c.backgroundColor, border: c.border, hex: s.dataset.hex }; });
  const hex = sw.hex; const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  log('K6.forced.swatch', sw.bg === `rgb(${rgb.join(', ')})` ? 'PASS' : 'FAIL', 'forced colors: swatch keeps its true fill and gets a system border', sw);
  await ev(page, () => document.querySelector('.swatch').focus()); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  const f = await ev(page, () => { const c = getComputedStyle(document.activeElement); return { outline: c.outline, bg: getComputedStyle(document.body).backgroundColor }; });
  log('K6.forced.focus', /solid/.test(f.outline) ? 'PASS' : 'FAIL', 'forced colors: focus indicator is an outline', f);
  // other controls in forced colors: do buttons keep a visible boundary?
  const btnb = await ev(page, () => { const b = document.getElementById('add-another'); const c = getComputedStyle(b); return { border: c.border, bg: c.backgroundColor, color: c.color }; });
  log('K6.forced.button', 'INFO', 'primary button in forced colors', btnb);
  await context.close();
}

// ------------------------------------------------------------------ K7: reset page by keyboard
{
  const { context, page } = await newPage(browser, server, 'light', { path: 'reset.html' });
  await page.waitForTimeout(600);
  log('K7.R1.focus', (await active(page)).startsWith('h1#reset-title') ? 'PASS' : 'FAIL', 'R1 initial focus: ' + await active(page) + ' (flow spec §8: Cancel; Sable 6.11: h1)');
  const order = []; for (let i = 0; i < 5; i++) { await page.keyboard.press('Tab'); order.push(await ev(page, () => { const e = document.activeElement; return (e.id || e.className) + ':' + e.textContent.trim().slice(0, 20); })); }
  log('K7.R1.order', 'INFO', 'tab order', order);
  await ev(page, () => document.getElementById('reset-go').focus());
  const t = await now(page);
  await page.keyboard.press('Enter'); await page.locator('#reset-title:has-text("App data reset")').waitFor({ timeout: 10000 }); await page.waitForTimeout(500);
  const s = await logSince(page, t);
  log('K7.R3', 'INFO', 'R2/R3 sequence', s.map((x) => `${x.t - t}ms ${x.kind === 'focus' ? 'FOCUS ' + x.target + ' ' + x.text : x.role + ': ' + x.text}`));
  log('K7.R3.focus', (await active(page)).startsWith('h1#reset-title') ? 'PASS' : 'FAIL', 'R3 focus: ' + await active(page));
  const live = s.filter((x) => x.kind === 'live');
  log('K7.R3.announce', live.length ? 'PASS' : 'FAIL', 'R2/R3: anything announced via a live region? (heading focus alone carries only the title; body "You\'re starting fresh" is not read)', live);
  await context.close();
}

// ------------------------------------------------------------------ K8: static pages structure
for (const p of ['how-it-works.html', 'resources.html']) {
  const { context, page } = await newPage(browser, server, 'light', { path: p });
  const info = await ev(page, () => ({
    h1: [...document.querySelectorAll('h1')].map((h) => h.textContent), skip: !!document.querySelector('a.skip-link'),
    landmarks: ['header', 'main', 'footer', 'nav'].map((t) => t + ':' + document.querySelectorAll(t).length).join(' '),
    back: (() => { const a = document.querySelector('header a'); return a ? { text: a.textContent.trim(), aria: a.getAttribute('aria-label') } : null; })(),
    badLinks: [...document.querySelectorAll('a')].filter((a) => /^(click here|here|link|more|read more)$/i.test(a.textContent.trim()) || /^https?:\/\//.test(a.textContent.trim())).map((a) => a.textContent.trim()),
    pathLinks: [...document.querySelectorAll('a')].filter((a) => /^(docs|knowledge)\//.test(a.textContent.trim())).map((a) => a.textContent.trim()),
    dupNames: (() => { const m = {}; document.querySelectorAll('a').forEach((a) => { const k = a.textContent.trim() + '|' + a.href; m[k] = 1; }); const names = {}; document.querySelectorAll('a').forEach((a) => { const n = a.textContent.trim(); (names[n] ||= new Set()).add(a.href); }); return Object.entries(names).filter(([, s]) => s.size > 1).map(([n]) => n); })(),
    newTab: [...document.querySelectorAll('a[target=_blank]')].length, current: document.querySelector('[aria-current=page]')?.textContent,
    words: document.querySelector('main').innerText.split(/\s+/).filter(Boolean).length,
  }));
  log(`K8.${p}`, info.badLinks.length || info.dupNames.length ? 'FAIL' : 'PASS', 'structure and link text', info);
  await context.close();
}
fs.writeFileSync(out, JSON.stringify(R, null, 1));
const f = R.filter((r) => r.status === 'FAIL'); console.log(`\n${R.length} checks, ${f.length} FAIL: ${f.map((x) => x.id).join(', ')}`);
await browser.close(); await server.close();
