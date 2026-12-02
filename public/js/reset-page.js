// reset.html (R1-R5). Imports only db.js, never app.js, so it works when the app is broken.
// Copy and focus: docs/design/flow-and-states.md section 8.
import { openDb, closeDb, listEntries, exportLibrary, resetAppData } from './db.js';

const $ = (id) => document.getElementById(id);
const title = $('reset-title'); const body = $('reset-body'); const actions = $('reset-actions');
const goBtn = $('reset-go'); const cancel = $('reset-cancel'); const exportBtn = $('reset-export');
const working = $('reset-working'); const bar = $('reset-bar'); const saved = $('reset-saved');
const status = $('reset-status'); const glyph = $('reset-glyph');

const GLYPHS = {
  warning: 'M10 2.5 18 16.5H2zM10 8v4M10 14.2v.1',
  success: 'M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM6.5 10.3l2.4 2.4 4.6-5',
  error: 'M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM10 6v5M10 13.4v.1',
};
function setGlyph(kind) {
  glyph.setAttribute('class', `glyph glyph--lg glyph--${kind}`);
  glyph.replaceChildren();
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', GLYPHS[kind]);
  glyph.append(p);
}
function say(text) { status.textContent = ''; setTimeout(() => { status.textContent = text; }, 30); }
function show(kind, t, b, buttons, speak = 'status') {
  setGlyph(kind);
  title.textContent = t; body.textContent = b;
  working.hidden = true; bar.hidden = true; saved.hidden = true;
  actions.replaceChildren(...buttons);
  document.title = `${t} — Color Palette Extractor`;
  title.focus();
  setTimeout(() => {                         // rule 0.2.2: focus first, body text about 150 ms later
    const r = $(speak === 'alert' ? 'reset-alert' : 'reset-status');
    r.textContent = ''; setTimeout(() => { r.textContent = b; }, 30);
  }, 150);
}
function link(text, href, primary) {
  const a = document.createElement('a');
  a.className = `btn ${primary ? 'btn--primary' : 'btn--tertiary'}`;
  a.href = href; a.textContent = text; return a;
}
function btn(text, primary, onClick) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = `btn ${primary ? 'btn--primary' : 'btn--tertiary'}`;
  b.textContent = text; b.addEventListener('click', onClick); return b;
}

let count = 0;
async function probe() {
  try {
    await openDb({ onBlocked() {}, onVersionChange() {} });
    count = (await listEntries({ limit: 1 })).length;
    if (count) {
      body.textContent = "This deletes every photo and palette saved in this browser, and your settings. This can't be undone. You may want to export a backup first.";
      exportBtn.hidden = false;
    }
  } catch { /* library cannot be opened: keep the plain copy, no export button */ }
}

async function doReset() {
  goBtn.setAttribute('aria-disabled', 'true'); exportBtn.setAttribute('aria-disabled', 'true');
  cancel.setAttribute('aria-disabled', 'true');
  working.hidden = false; bar.hidden = false; saved.hidden = true;
  working.focus();
  try {
    await resetAppData({
      onBlocked: () => show('warning', 'Close other tabs to finish',
        'Another tab has this app open. Close it and the reset will finish by itself.',
        [btn('Try again', true, doReset), link('Back to the app', 'index.html', false)], 'alert'),
    });
    show('success', 'App data reset', "Everything saved in this browser was removed. You're starting fresh.",
      [link('Start fresh', 'index.html', true)]);
  } catch {
    show('error', "Couldn't reset app data", "Your browser didn't allow it. Clear this site's data in your browser settings, then reload.",
      [btn('Reload page', true, () => location.reload())], 'alert');
  }
}

goBtn.addEventListener('click', () => { if (goBtn.getAttribute('aria-disabled') !== 'true') doReset(); });
exportBtn.addEventListener('click', async () => {
  if (exportBtn.getAttribute('aria-disabled') === 'true') return;
  try {
    const blob = await exportLibrary();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `palette-library-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    saved.hidden = false; say('Backup saved.');
  } catch { say("Couldn't save a backup."); }
  exportBtn.focus();
});
window.addEventListener('pagehide', () => { try { closeDb(); } catch { /* ignore */ } });

title.focus();
probe();
