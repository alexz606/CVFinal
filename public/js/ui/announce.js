// Live regions (flow spec 0.3). A persistent status + alert pair at page level and inside every <dialog>.
// announce() writes to the pair of the topmost open modal dialog, else the page pair.
import { $, el, sleep } from './dom.js';

const stack = [];       // open modal dialogs, topmost last
let toastTimers = new WeakMap();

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
  setTimeout(() => { r.textContent = text; }, 30);
}
/** Rule 0.2.2: focus has moved to a button; write the alert about 150 ms later. */
export function alertAfterFocus(text) { setTimeout(() => announce(text, 'alert'), 150); }

/** In-flow toast (never fixed, never focusable). Visual only unless `say` is given. */
export function toast(text, { say, ms = 3000 } = {}) {
  const dlg = top();
  const inner = dlg ? $('.toast-region__inner', dlg) : $('#page-toasts-inner');
  const t = el('p', { class: 'toast glass-thick', text });
  inner.replaceChildren(t);
  let paused = false;
  let timer;
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => { if (paused) return arm(); t.remove(); }, ms); };
  t.addEventListener('mouseenter', () => { paused = true; });
  t.addEventListener('mouseleave', () => { paused = false; });
  arm();
  if (say) announce(say, 'status');
  return t;
}
export { sleep };
