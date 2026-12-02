// Live regions (flow spec 0.3). A persistent status + alert pair at page level and inside every <dialog>.
// announce() writes to the pair of the topmost open modal dialog, else the page pair.
import { $, el, sleep } from './dom.js';

const stack = [];       // open modal dialogs, topmost last
const timers = new Set();

function top() {
  while (stack.length && !stack[stack.length - 1].open) stack.pop();
  return stack[stack.length - 1] || null;
}

/** Open a <dialog> modally and keep track of it for announce() and toasts. */
export function openModal(dlg) {
  if (dlg.open) return;
  dlg.showModal();
  stack.push(dlg);
  dlg.addEventListener('close', () => { const i = stack.indexOf(dlg); if (i >= 0) stack.splice(i, 1); }, { once: true });
}
export const topDialog = top;

function region(kind) {
  const root = top() || $('#page-live').parentElement;
  const scope = top() ? $(`[data-live="${kind}"]`, top()) : $(`#page-live [data-live="${kind}"]`);
  return scope || $(`#page-live [data-live="${kind}"]`) || root;
}

/** Clear first, write on the next tick, so a repeated message speaks again. */
export function announce(text, kind = 'status') {
  const r = region(kind);
  r.textContent = '';
  const t = setTimeout(() => { timers.delete(t); r.textContent = text; }, 30);
  timers.add(t);
}
/** Drop every status/alert still queued and empty the live regions (D-010 F2: focus moved to the heading). */
export function cancelAnnouncements() {
  for (const t of timers) clearTimeout(t);
  timers.clear();
  document.querySelectorAll('[data-live]').forEach((r) => { r.textContent = ''; });
}
/** Rule 0.2.2: focus has moved to a button; write the alert about 150 ms later. */
export function alertAfterFocus(text) { const t = setTimeout(() => { timers.delete(t); announce(text, 'alert'); }, 150); timers.add(t); }

/** In-flow toast (never fixed, never focusable). Visual only unless `say` is given. */
export function toast(text, { say, ms = 5000 } = {}) {
  const dlg = top();
  const inner = dlg ? $('.toast-region__inner', dlg) : $('#page-toasts-inner');
  const t = el('p', { class: 'toast glass-thick', text });
  inner.replaceChildren(t);
  setTimeout(() => t.remove(), ms);   // at least 5 s on screen; the status text is announced separately
  if (say) announce(say, 'status');
  return t;
}
export { sleep };
