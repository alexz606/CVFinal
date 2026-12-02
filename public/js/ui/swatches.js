// Palette list (swatch buttons), share bar and copy feedback (D1, D3, D4, D6). Used by the result and the entry dialog.
import { formatColor, sharePercents } from '../color/color.js';
import { el, cap } from './dom.js';
import { announce } from './announce.js';
import { S } from './strings.js';

const FORMAT_LABEL = { hex: 'HEX', rgb: 'RGB', hsl: 'HSL' };
export const valueOf = (color, format) => formatColor(color.rgb, format);

/** Fill <ul> and the aria-hidden share bar. Per-item values only through style.setProperty (CSP, D-003). */
export function renderPalette({ list, bar, colors, format }) {
  list.replaceChildren();
  bar.replaceChildren();
  const pcts = sharePercents(colors);   // largest remainder: always totals 100 (Iris)
  colors.forEach((c, i) => {
    const value = valueOf(c, format);
    const pct = pcts[i];
    const name = cap(c.name);
    const label = `${name}, ${value}, ${pct}%${format === 'hex' ? '' : `, hex ${c.hex}`}. Copy as ${FORMAT_LABEL[format]}.`;
    const badge = el('span', { class: 'badge-copied', 'aria-hidden': 'true', hidden: true });
    const btn = el('button', { type: 'button', class: 'swatch color-chip', 'data-testid': 'swatch', 'aria-label': label, dataset: { hex: c.hex } },
      el('span', { class: 'swatch__name', text: name }),
      el('span', { class: 'swatch__value', text: value }),
      el('span', { class: 'swatch__share', text: `${pct}%` }),
      badge);
    btn.style.setProperty('--swatch', c.hex);
    btn.style.setProperty('--swatch-ink', c.textColor);
    btn.style.setProperty('--i', String(Math.min(i, 7)));
    const li = el('li', { class: 'swatches__item' }, btn);
    btn.addEventListener('click', () => copySwatch(btn, li, badge, value));
    list.append(li);
    const seg = el('span', { class: 'sharebar__seg color-chip' });
    seg.style.setProperty('--swatch', c.hex);
    seg.style.setProperty('--share', String(Math.max(c.share, 0.02)));
    bar.append(seg);
  });
}

async function writeClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

const badgeTimers = new WeakMap();
export function flashBadge(badge) {
  badge.hidden = false;
  clearTimeout(badgeTimers.get(badge));
  badgeTimers.set(badge, setTimeout(() => { badge.hidden = true; }, 3000));
}

async function copySwatch(btn, li, badge, value) {
  if (await writeClipboard(value)) {
    flashBadge(badge);
    announce(S.copied(value), 'status');
  } else {
    showPopover(li, value, btn);
  }
}

/** D6: the value as selected text in a small popover; focus carries the message. */
export function showPopover(anchor, text, returnFocus) {
  anchor.querySelector('.popover')?.remove();
  const hintId = `pop-hint-${Date.now()}`;
  const sel = el('span', { class: 'popover__value', tabindex: '-1', 'aria-describedby': hintId, text });
  const pop = el('div', { class: 'popover surface', role: 'group', 'aria-label': 'Copy manually' }, sel, el('span', { class: 'popover__hint', id: hintId, text: S.clipboardBlocked }));
  anchor.append(pop);
  let escaping = false;
  const close = () => { pop.remove(); };
  sel.addEventListener('blur', () => { if (!escaping) close(); });
  sel.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopPropagation(); escaping = true;       // do not let Esc also close an open dialog
    close(); if (returnFocus) returnFocus.focus();
  });
  sel.focus();
  const r = document.createRange(); r.selectNodeContents(sel);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}

/** D4: copy every value, one per line, in the chosen format. */
export async function copyAll(colors, format, badge, popoverAnchor, returnFocus) {
  const text = colors.map((c) => valueOf(c, format)).join('\n');
  if (await writeClipboard(text)) {
    flashBadge(badge);
    announce(S.copiedAll(colors.length), 'status');
  } else {
    showPopover(popoverAnchor, text, returnFocus);
  }
}
