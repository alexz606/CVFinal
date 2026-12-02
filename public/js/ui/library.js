// Library grid (M1), delete and Undo (M2, D-006) and the entry detail dialog (M3).
import { $, el, icon, formatDate, urlBag } from './dom.js';
import { announce, alertAfterFocus, openModal } from './announce.js';
import { renderPalette, copyAll } from './swatches.js';
import { S, plural } from './strings.js';

const PAGE = 60;

export function createLibrary({ db, getFormat, showS1, onChanged }) {
  const grid = $('#library-grid'); const empty = $('#library-empty'); const loading = $('#library-loading');
  const countEl = $('#library-count'); const undoBtn = $('#undo-delete'); const more = $('#library-more');
  const note = $('#library-note'); const noteText = $('#library-note-text');
  const heading = $('#library-title');
  let entries = []; let shown = PAGE; let undoEntry = null; let noteRetry = null;
  const urls = urlBag();
  let loaded = false;

  // ---- grid -------------------------------------------------------------------------------
  function card(e) {
    const date = formatDate(e.createdAt);
    const n = e.colors.length;
    const strip = el('div', { class: 'card__strip', 'aria-hidden': 'true' });
    e.colors.slice(0, 6).forEach((c) => {
      const s = el('span', { class: 'card__seg color-chip' });
      s.style.setProperty('--swatch', c.hex); s.style.setProperty('--share', String(Math.max(c.share, 0.03)));
      strip.append(s);
    });
    const open = el('button', { type: 'button', class: 'card__open', 'aria-label': `${e.name}, ${date}, ${plural(n, 'color')}`, 'aria-haspopup': 'dialog' },
      el('span', { class: 'card__name', text: e.name }),
      el('span', { class: 'card__meta', text: date }),
      el('span', { class: 'card__meta', text: plural(n, 'color') }));
    const del = el('button', { type: 'button', class: 'card__delete btn btn--icon glass', 'aria-label': `Delete ${e.name}, ${date}`, 'data-testid': 'library-delete' },
      icon(['M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6']));
    const art = el('article', { class: 'surface card', 'data-testid': 'library-item', dataset: { id: e.id } },
      el('div', { class: 'card__media' }, el('img', { alt: '', src: urls.make(e.thumb), loading: 'lazy' }), strip),
      el('div', { class: 'card__text' }, open), del);
    open.addEventListener('click', () => openEntry(e.id, open));
    del.addEventListener('click', () => remove(e.id));
    return el('li', { class: 'grid__item' }, art);
  }

  function render() {
    urls.revokeAll();
    loading.hidden = true;
    grid.replaceChildren(...entries.slice(0, shown).map(card));
    grid.hidden = entries.length === 0;
    empty.hidden = entries.length !== 0;
    more.hidden = entries.length <= shown;
    countEl.hidden = entries.length === 0;
    countEl.textContent = plural(entries.length, 'photo');
  }

  async function refresh({ focusId } = {}) {
    const t = setTimeout(() => { if (!loaded) loading.textContent = `Loading your library… ${S.libLoadingMore}`; }, 3000);
    try { entries = await db.listEntries(); } catch (e) { entries = []; if (e && e.code === 'U2') { /* handled by banner */ } }
    clearTimeout(t); loaded = true;
    render();
    if (focusId) $(`[data-id="${CSS.escape(focusId)}"] .card__open`, grid)?.focus();
    if (onChanged) await onChanged();
    return entries;
  }
  $('#library-more-btn').addEventListener('click', () => { shown += PAGE; render(); });

  // ---- notes and undo ----------------------------------------------------------------------
  function showNote(text, retry) {
    noteText.textContent = text; noteRetry = retry; note.hidden = false;
    const b = $('#library-note-retry'); b.focus(); alertAfterFocus(text);
  }
  $('#library-note-retry').addEventListener('click', () => { note.hidden = true; noteRetry?.(); });
  $('#library-note-dismiss').addEventListener('click', () => { note.hidden = true; heading.focus(); });

  async function remove(id) {
    note.hidden = true;
    let entry;
    try { entry = await db.getEntry(id); } catch { return showNote(S.deleteFail, () => remove(id)); }
    if (!entry) { await refresh(); return; }
    try { await db.deleteEntry(id); } catch { return showNote(S.deleteFail, () => remove(id)); }
    undoEntry = entry;
    undoBtn.hidden = false;
    await refresh();
    undoBtn.focus();
    announce(S.deletedStatus, 'status');
  }
  undoBtn.addEventListener('click', async () => {
    if (!undoEntry) return;
    const entry = undoEntry;
    try { await db.restoreEntry(entry); }
    catch (e) {
      if (e && e.code === 'S1') showS1();
      return showNote(S.restoreFail, () => undoBtn.click());
    }
    undoEntry = null; undoBtn.hidden = true;
    await refresh({ focusId: entry.id });
    announce(S.restored, 'status');
  });

  // ---- entry detail ------------------------------------------------------------------------
  const dlg = $('#entry-dialog'); const eTitle = $('#entry-title'); const eDate = $('#entry-date');
  const eImages = $('#entry-images'); const eMsg = $('#entry-message'); const ePal = $('#entry-palette');
  const eUrls = urlBag();
  let current = null;

  function paintEntry() {
    if (!current) return;
    renderPalette({ list: $('#entry-swatches'), bar: $('#entry-sharebar'), colors: current.colors, format: getFormat() });
  }
  function setMissing() {
    eTitle.textContent = S.entryMissing.title; eDate.textContent = '';
    eMsg.textContent = S.entryMissing.body; eMsg.hidden = false;
    eImages.hidden = true; ePal.hidden = true;
    $('#entry-copy-all').hidden = true; $('#entry-delete').hidden = true;
    $('#entry-done').focus(); alertAfterFocus(`${S.entryMissing.title}. ${S.entryMissing.body}`);
  }
  async function openEntry(id, opener) {
    current = null;
    $('#entry-copy-all').hidden = false; $('#entry-delete').hidden = false;
    const listed = entries.find((e) => e.id === id);
    eTitle.textContent = listed ? listed.name : S.opening;
    eDate.textContent = listed ? formatDate(listed.createdAt) : '';
    eMsg.textContent = S.opening; eMsg.hidden = false; eImages.hidden = true; ePal.hidden = true;
    openModal(dlg);
    eTitle.focus();
    let entry;
    try { entry = await db.getEntry(id); } catch { entry = null; }
    if (!dlg.open) return;
    if (!entry) return setMissing();
    current = entry;
    const n = entry.colors.length;
    eTitle.textContent = entry.name; eDate.textContent = formatDate(entry.createdAt);
    eMsg.hidden = true;
    const o = $('#entry-orig'); const q = $('#entry-quant');
    o.src = eUrls.make(entry.original); o.alt = S.imgOrig(entry.name);
    q.src = eUrls.make(entry.result); q.alt = S.imgResult(n);
    eImages.hidden = false; ePal.hidden = false;
    paintEntry();
  }
  dlg.addEventListener('close', () => {
    eUrls.revokeAll(); $('#entry-orig').removeAttribute('src'); $('#entry-quant').removeAttribute('src'); current = null;
  });
  $('#entry-done').addEventListener('click', () => dlg.close());
  $('#entry-delete').addEventListener('click', () => { const id = current && current.id; dlg.close(); if (id) remove(id); });
  $('#entry-copy-all').addEventListener('click', () => {
    if (current) copyAll(current.colors, getFormat(), $('#entry-copy-badge'), $('#entry-copy-all').parentElement, $('#entry-copy-all'));
  });

  return { refresh, paintEntry, get count() { return entries.length; }, get entries() { return entries; } };
}
