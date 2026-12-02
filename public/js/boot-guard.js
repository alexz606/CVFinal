/* Boot guard (classic external script, no dependencies). Shows the static boot-failure line when the app did not
   start: window.__appReady is not set within 8 s, or a script error / failed script load happens before that.
   No inline code anywhere (CSP, D-003). Flow spec section 8.1. */
(function () {
  'use strict';
  function show() {
    if (window.__appReady) return;
    var el = document.getElementById('boot-failure');
    if (el && el.hasAttribute('hidden')) el.removeAttribute('hidden');
  }
  // Capture phase also sees failed <script> / <link> loads (they do not bubble).
  window.addEventListener('error', function (ev) {
    var t = ev && ev.target;
    if (t && t !== window && t.tagName && t.tagName !== 'SCRIPT') return;   // a broken image is not a boot failure
    show();
  }, true);
  window.addEventListener('unhandledrejection', show);
  window.setTimeout(show, 8000);
})();
