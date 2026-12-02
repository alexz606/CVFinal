// Small DOM helpers. User-controlled text is only ever set with textContent (docs/security.md).
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c);
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** 20 px line glyph from one or more path strings. Decorative (aria-hidden). */
export function icon(paths, cls = 'glyph') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const d of [].concat(paths)) { const p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}
export const ICONS = {
  check: 'm4.5 10.5 3.5 3.5 7.5-8',
  error: ['M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M10 6v5M10 13.4v.1'],
  warning: ['M10 2.5 18 16.5H2z', 'M10 8v4M10 14.2v.1'],
  info: ['M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M10 9v5M10 6.2v.1'],
};

const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
export const formatDate = (ms) => dateFmt.format(new Date(ms));
export function cameraName(d = new Date()) {
  const t = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `Camera photo, ${dateFmt.format(d)}, ${t}`;
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Track object URLs so each one is revoked (privacy and memory). */
export function urlBag() {
  const urls = new Set();
  return {
    make(blob) { const u = URL.createObjectURL(blob); urls.add(u); return u; },
    revokeAll() { for (const u of urls) URL.revokeObjectURL(u); urls.clear(); },
    revoke(u) { if (urls.delete(u)) URL.revokeObjectURL(u); },
  };
}
