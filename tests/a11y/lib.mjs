// Shared helpers for the accessibility audit (Noor). Reuses tests/e2e/helpers.mjs (server with netlify headers, axe path).
import { startServer, launchChromium, withAxe } from '../e2e/helpers.mjs';
export { startServer, launchChromium, withAxe };

export const MODES = {
  light: { colorScheme: 'light' },
  dark: { colorScheme: 'dark' },
  reduced: { reducedMotion: 'reduce' },
  forced: { forcedColors: 'active' },
  w320: { viewport: { width: 320, height: 640 } },
  zoom200: { viewport: { width: 640, height: 400 } },   // 1280x800 at 200 % browser zoom = 640x400 CSS px
};
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Record every text written to a live region (page or dialog) and every focus change, with timestamps. */
export const RECORDER = () => {
  window.__log = [];
  const t0 = performance.now();
  const name = (e) => e ? `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.getAttribute && e.getAttribute('aria-label') ? '[' + e.getAttribute('aria-label') + ']' : ''}` : 'null';
  addEventListener('focusin', (e) => window.__log.push({ t: Math.round(performance.now() - t0), kind: 'focus', target: name(e.target), text: (e.target.textContent || '').trim().slice(0, 60) }), true);
  const start = () => new MutationObserver((ms) => {
    for (const m of ms) {
      const n = m.target.nodeType === 3 ? m.target.parentElement : m.target;
      const reg = n && n.closest && n.closest('[data-live],[role=alert],[role=status],#reset-status,#reset-alert');
      if (!reg) continue;
      const text = reg.textContent.trim();
      if (!text) continue;
      const dlg = reg.closest('dialog');
      window.__log.push({ t: Math.round(performance.now() - t0), kind: 'live', role: reg.getAttribute('role') || reg.dataset.live, where: dlg ? '#' + dlg.id : 'page', id: reg.id || '', text: text.slice(0, 120) });
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  if (document.documentElement) start(); else addEventListener('DOMContentLoaded', start);
};

export async function newPage(browser, server, mode = 'light', { path = '', extra = {}, ctx = null, beforeGoto = null } = {}) {
  const context = ctx || await browser.newContext({ ...(MODES[mode] || {}), permissions: ['clipboard-read', 'clipboard-write'], ...extra });
  if (!ctx) { await withAxe(context); await context.addInitScript(RECORDER); }
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push('console: ' + m.text()); });
  if (beforeGoto) await beforeGoto(page);
  await page.goto(server.url + path + (path.includes('?') ? '&test' : '?test'));
  if (!path || path.startsWith('index')) await page.waitForFunction(() => window.__appReady === true, null, { timeout: 30000 });
  return { context, page };
}

export async function axe(page) {
  const r = await page.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), AXE_TAGS);
  return {
    violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, wcag: v.tags.filter((t) => /^wcag\d/.test(t)).join(','), nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(1, 3).join(' | ').slice(0, 220)) })),
    incomplete: r.incomplete.map((v) => v.id),
  };
}

export async function waitD1(page) {
  await page.getByTestId('swatch').first().waitFor({ timeout: 20000 });
  await page.getByTestId('library-item').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
}
