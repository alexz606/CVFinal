// Settings dialog (section 11) and export/import (section 10.4).
import { $, $$ } from './dom.js';
import { announce, alertAfterFocus, openModal } from './announce.js';
import { S, plural } from './strings.js';

export const K_MIN = 3, K_MAX = 10, K_DEFAULT = 6;
export const clampK = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(K_MAX, Math.max(K_MIN, n)) : K_DEFAULT; };

/** Open a native file picker from a detached input (placed in the topmost open dialog so it is not inert). */
export function pickFile(accept, onFile, onCancel) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = accept; input.className = 'visually-hidden'; input.tabIndex = -1;
  (document.querySelector('dialog[open]') || document.body).append(input);
  const done = () => input.parentNode && input.parentNode.removeChild(input);
  input.addEventListener('change', () => { const f = input.files && input.files[0]; done(); if (f) onFile(f); });
  input.addEventListener('cancel', () => { done(); if (onCancel) onCancel(); });
  input.click();
}

const mb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(0.1, n / 1e6).toFixed(1)} MB`);

export function createSettings({ db, state, onFormatChange, onImported, showS1 }) {
  const dlg = $('#settings-dialog'); const kInput = $('#set-k');
  const ioLine = $('#io-line'); const ioText = $('#io-line-text'); const ioNote = $('#io-note'); const ioBad = $('#io-bad');

  const hideIo = () => { ioLine.hidden = true; ioNote.hidden = true; ioBad.hidden = true; };
  function paintFormat() { $$('input[name="format"]', dlg).forEach((r) => { r.checked = r.value === state.format; }); }
  function paintK() { kInput.value = String(state.k); }

  async function saveK(v) {
    state.k = clampK(v); paintK();
    try { await db.setSetting('k', state.k); } catch { /* falls back to the default silently */ }
  }
  kInput.addEventListener('change', () => saveK(kInput.value));
  $('#k-dec').addEventListener('click', () => saveK(state.k - 1));
  $('#k-inc').addEventListener('click', () => saveK(state.k + 1));
  $$('input[name="format"]', dlg).forEach((r) => r.addEventListener('change', async () => {
    if (!r.checked) return;
    state.format = r.value; onFormatChange();
    announce(S.formatNow(r.value.toUpperCase()), 'status');
    try { await db.setSetting('colorFormat', state.format); } catch { /* ignore */ }
  }));

  async function paintStorage() {
    const st = $('#set-storage'); const ps = $('#set-persist'); const s2 = $('#set-s2');
    try {
      const e = await db.estimateStorage();
      st.textContent = e.usage != null && e.quota != null ? `${mb(e.usage)} of ${mb(e.quota)} used` : S.storageNA;
      let granted;
      try { granted = await db.getSetting('persistGranted'); } catch { granted = undefined; }
      s2.hidden = !(e.persisted === false && granted === false);
      ps.textContent = e.persisted ? S.persistGranted : '';
      ps.hidden = !e.persisted;
    } catch { st.textContent = S.storageNA; }
  }

  function open() {
    hideIo(); paintK(); paintFormat();
    openModal(dlg); $('#settings-title').focus();
    paintStorage();
  }
  $('#settings-done').addEventListener('click', () => dlg.close());

  // ---- export ------------------------------------------------------------------------------
  async function exportBackup(returnTo) {
    hideIo(); ioText.textContent = S.preparingBackup; ioLine.hidden = false;
    try {
      const blob = await db.exportLibrary();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `palette-library-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a); a.click(); a.parentNode.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      ioLine.hidden = true; $('#io-note-text').textContent = S.backupSaved; ioNote.hidden = false;
      announce(S.backupSaved, 'status');
    } catch (e) {
      ioLine.hidden = true;
      if (e && e.code === 'S1') showS1();
      $('#io-note-text').textContent = "Couldn't save a backup."; ioNote.hidden = false; announce("Couldn't save a backup.", 'alert');
    }
    if (returnTo) returnTo.focus();
  }
  $('#export-btn').addEventListener('click', () => exportBackup($('#export-btn')));
  $('#io-note-dismiss').addEventListener('click', () => { ioNote.hidden = true; $('#export-btn').focus(); });

  // ---- import ------------------------------------------------------------------------------
  async function importFile(file) {
    hideIo(); ioText.textContent = S.importing; ioLine.hidden = false;
    const before = state.countEntries();
    try {
      const res = await db.importLibrary(file);
      await onImported();
      const added = Math.max(0, state.countEntries() - before);
      const already = Math.max(0, res.photos - added);
      ioLine.hidden = true;
      const skipped = res.skipped || 0;
      const text = `Added ${plural(added, 'photo')} to your library.${already ? ` ${already} ${already === 1 ? 'was' : 'were'} already here.` : ''}${skipped ? ` ${skipped} ${skipped === 1 ? 'was' : 'were'} skipped.` : ''}`;
      $('#io-note-text').textContent = text; ioNote.hidden = false;
      announce(text, 'status');
    } catch (e) {
      ioLine.hidden = true;
      if (e && e.code === 'S1') { showS1(); return; }
      const msg = e && e.code === 'TOO_LARGE' ? S.importTooLarge : S.importBad;
      $('#io-bad-text').textContent = msg;
      ioBad.hidden = false; $('#io-bad-choose').focus(); alertAfterFocus(msg);
    }
  }
  const choose = () => pickFile('application/json,.json', importFile);
  $('#import-btn').addEventListener('click', choose);
  $('#io-bad-choose').addEventListener('click', choose);

  return { open, exportBackup, importFile, pickBackup: choose, dialog: dlg };
}
