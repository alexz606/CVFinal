// Color Palette Extractor: app shell. Wires UI <-> vision-client.js <-> db.js (docs/design/flow-and-states.md).
// Only published interfaces are used: no direct indexedDB or cv.* calls here.
import * as dbMod from './db.js';
import { DbError } from './db.js';
import { createVisionClient } from './vision-client.js';
import { finalizePalette } from './color/color.js';
import { $, $$, el, icon, ICONS, urlBag } from './ui/dom.js';
import { announce, alertAfterFocus, cancelAnnouncements, toast, openModal } from './ui/announce.js';
import { S, plural } from './ui/strings.js';
import { validate, validationText, decodeBlob, resultPng, prepareImages } from './ui/capture.js';
import { renderPalette, copyAll } from './ui/swatches.js';
import { createLibrary } from './ui/library.js';
import { createSettings, clampK, K_DEFAULT, pickFile } from './ui/settings.js';
import { createCamera } from './ui/camera.js';

const state = { k: K_DEFAULT, format: 'hex', engineSeen: false, dead: false, countEntries: () => 0 };
let mode = 'idle';          // 'idle' | 'working' | 'result'
let job = null;             // the photo being processed (kept until the person leaves the result)
let res = null;             // the result on screen: {name, colors, entryId, saved, ...}
let tokenCounter = 0;
let jobUrls = urlBag();     // object URLs of the photo being processed
let stageUrls = urlBag();   // object URLs of the result on screen

// ---- database wrapper: after U2 (versionchange) nothing calls db.js any more ------------------
const dbApi = {};
for (const n of ['listEntries', 'getEntry', 'deleteEntry', 'restoreEntry', 'getSetting', 'setSetting', 'estimateStorage',
  'requestPersist', 'exportLibrary', 'importLibrary', 'savePhotoWithPalette']) {
  dbApi[n] = (...a) => (state.dead ? Promise.reject(new DbError('U2', 'Reload to keep using the app.')) : dbMod[n](...a));
}

// ---- feature detection (B1) -------------------------------------------------------------------
const supported = !!(window.Worker && window.indexedDB && window.WebAssembly);
if (!supported) {
  $('#home').hidden = true; $('#unsupported').hidden = false; $('#unsupported-title').focus();
  window.__appReady = true;
} else {
  boot();
}

function boot() {
  const params = new URLSearchParams(location.search);
  const testMode = params.has('test');
  const jt = testMode ? Number(params.get('jobTimeoutMs')) : NaN;      // test hook only (?test&jobTimeoutMs=1)
  const vision = createVisionClient({ workerUrl: 'worker.js', readyTimeoutMs: 30000, jobTimeoutMs: Number.isFinite(jt) && jt > 0 ? jt : 20000 });
  if (testMode) window.__app = { vision, db: dbMod };

  // ---- elements -------------------------------------------------------------------------------
  const addPanel = $('#add-panel'); const tray = $('#tray'); const resultEl = $('#result');
  const fileInput = $('#file-input'); const addError = $('#add-error'); const h1 = $('#page-title');
  const trayLine = $('#tray-line'); const traySub = $('#tray-sub'); const trayBar = $('#tray-bar');
  const resultTitle = $('#result-title'); const savedStrip = $('#saved-strip');
  const banners = $('#banners'); const engineLine = $('#engine-line');

  // ---- banners (E1, U1, U2): at most 2 visible, the rest behind "[n more]" (D-009 S8) -------------------
  const MAX_BANNERS = 2;
  let bannerSpecs = []; let bannersExpanded = false;
  function renderBanners(focusId) {
    const hadFocus = banners.contains(document.activeElement);
    const shown = bannersExpanded ? bannerSpecs : bannerSpecs.slice(0, MAX_BANNERS);
    const nodes = shown.map((sp) => {
      const live = sp.kind === 'error' ? 'group' : 'status';        // U1/U2 are status banners; E1's alert is spoken via the alert region
      return el('div', { class: `glass-thick banner banner--${sp.kind}`, role: live, 'aria-label': sp.title, dataset: { id: sp.id }, 'data-testid': sp.kind === 'error' ? 'banner-error' : 'banner' },
        icon(ICONS[sp.kind === 'error' ? 'error' : sp.kind === 'warning' ? 'warning' : 'info'], `glyph glyph--${sp.kind === 'error' ? 'danger' : sp.kind}`),
        el('div', { class: 'banner__text' }, el('p', { class: 'banner__title', text: sp.title }), el('p', { class: 'banner__body', id: `${sp.id}-body`, text: sp.body })),
        el('div', { class: 'btn-row banner__actions' }, ...sp.actions));
    });
    const extra = bannerSpecs.length - MAX_BANNERS;
    if (extra > 0) {
      const more = btn(bannersExpanded ? 'Show fewer' : `${extra} more`, 'btn--tertiary banner-more', () => { bannersExpanded = !bannersExpanded; renderBanners(); }, 'banners-more');
      more.setAttribute('aria-expanded', String(bannersExpanded));
      if (!bannersExpanded) more.setAttribute('aria-label', `${extra} more messages`);
      nodes.push(more);
    }
    banners.replaceChildren(...nodes);
    if (focusId) return banners.querySelector(`[data-id="${focusId}"]`);
    if (hadFocus && !banners.contains(document.activeElement)) h1.focus();   // rule 0.2.5
    return null;
  }
  function clearBanner(id) {
    if (!bannerSpecs.some((b) => b.id === id)) return;
    bannerSpecs = bannerSpecs.filter((b) => b.id !== id);
    renderBanners();
  }
  function showBanner({ id, kind, title, body, actions = [], focusIndex = -1, alert = true }) {
    const hadFocus = banners.contains(document.activeElement);
    bannerSpecs = [{ id, kind, title, body, actions }, ...bannerSpecs.filter((b) => b.id !== id)];
    const node = renderBanners(id);
    if (!node) return null;
    if (focusIndex >= 0) {
      const target = $$('button, a', node)[focusIndex];
      if (target) { target.focus(); if (alert) alertAfterFocus(`${title}. ${body}`); }
    } else {
      if (hadFocus && !banners.contains(document.activeElement)) h1.focus();
      if (alert) announce(`${title}. ${body}`, 'status');
    }
    return node;
  }
  const btn = (text, cls, fn, id) => el('button', { type: 'button', class: `btn ${cls}`, id, onclick: fn, text });
  const resetLink = (cls = 'btn--tertiary') => el('a', { class: `btn ${cls}`, href: 'reset.html', text: 'Reset app data' });

  // ---- add controls: aria-disabled while working or after U2 (A9) -----------------------------------
  let u2 = false;
  function addBlockedReason() {
    if (u2) return S.u2Hint;
    if (mode === 'working') return S.disabledHint;
    return null;
  }
  function applyAddState() {
    const off = !!addBlockedReason();
    $$('[data-add]').forEach((b) => {
      if (off) { b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-describedby', u2 ? 'u2-body' : 'tray-hint'); }
      else { b.removeAttribute('aria-disabled'); b.removeAttribute('aria-describedby'); }
    });
    addPanel.classList.toggle('is-compact', mode === 'working');
  }
  /** Run `fn` only if adding is allowed; otherwise say why, once. */
  const guard = (fn) => (ev) => {
    const why = addBlockedReason();
    if (why) { ev && ev.preventDefault && ev.preventDefault(); announce(why, 'status'); return; }
    fn(ev);
  };

  // ---- stage switching ---------------------------------------------------------------------------
  function showStage(which) {
    mode = which === 'working' ? 'working' : which === 'result' ? 'result' : 'idle';
    addPanel.hidden = which === 'result';
    tray.hidden = which !== 'working';
    resultEl.hidden = which !== 'result';
    applyAddState();
    updateGuards();
  }
  function updateGuards() { /* beforeunload reads mode/res directly */ }
  window.addEventListener('beforeunload', (e) => {
    if (mode === 'working' || (res && !res.saved && mode === 'result')) { e.preventDefault(); e.returnValue = ''; }
  });

  // ---- add error line (F1-F3) -------------------------------------------------------------------
  function showAddError(code) {
    const text = validationText[code];
    addError.replaceChildren(icon(ICONS.error, 'glyph glyph--danger'), el('span', { text }));
    addError.hidden = false; addPanel.classList.add('has-error');
    if (mode === 'result') { addPanel.hidden = false; addPanel.classList.add('is-compact'); }   // the panel is hidden behind a result: show it compactly
    $('#add-btn').focus();
    alertAfterFocus(text);
  }
  function clearAddError() {
    addError.hidden = true; addError.replaceChildren(); addPanel.classList.remove('has-error');
    if (mode === 'result') { addPanel.hidden = true; addPanel.classList.remove('is-compact'); }
  }

  // ---- photo intake --------------------------------------------------------------------------------
  function addFiles(files) {
    const list = [...files].filter(Boolean);
    if (!list.length) return;
    if (list.length > 1) toast(S.f4(list[0].name), { say: S.f4(list[0].name) });
    startPhoto(list[0], list[0].name || 'Photo');
  }
  fileInput.addEventListener('change', () => { const f = [...fileInput.files]; fileInput.value = ''; addFiles(f); });
  const openPicker = () => fileInput.click();
  for (const id of ['#add-btn', '#add-another', '#empty-add']) $(id).addEventListener('click', guard(openPicker));

  async function loadSample(path, name) {
    clearAddError();
    try {
      const r = await fetch(path);
      if (!r.ok) throw new Error('sample');
      startPhoto(await r.blob(), name);
    } catch { showAddError('F3'); }
  }
  $('#sample-fruits').addEventListener('click', guard(() => loadSample('samples/fruits.jpg', 'Fruits sample')));
  $('#sample-baboon').addEventListener('click', guard(() => loadSample('samples/baboon.jpg', 'Baboon sample')));

  // drag and drop (H2) and paste (H3)
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  function dragOn(on) {
    addPanel.classList.toggle('is-dragover', on);
    const t = $('#add-title'); t.textContent = on ? S.dropLabel : t.dataset.default;
  }
  document.addEventListener('dragenter', (e) => { if (hasFiles(e)) { e.preventDefault(); dragDepth++; if (!addBlockedReason()) dragOn(true); } });
  document.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  document.addEventListener('dragleave', (e) => { if (hasFiles(e)) { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dragOn(false); } });
  document.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; dragOn(false);
    if (document.querySelector('dialog[open]')) return;
    guard(() => addFiles(e.dataTransfer.files))();
  });
  document.addEventListener('paste', (e) => {
    if (document.querySelector('dialog[open]')) return;
    const files = [...(e.clipboardData ? e.clipboardData.files : [])].filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); guard(() => addFiles(files))(); }
  });

  // ---- engine status (H1, E1) ----------------------------------------------------------------------
  let engineTimer = 0; let e1Fails = 0; let e1Shown = false;
  vision.onStatus(({ state: st }) => {
    engineLine.dataset.state = st;
    clearTimeout(engineTimer);
    if (st === 'loading') {
      engineTimer = setTimeout(() => {
        if (vision.state !== 'loading' || job) return;
        engineLine.textContent = state.engineSeen ? S.engineWarm : S.engineWarmFirst;
        engineLine.hidden = false; announce(engineLine.textContent, 'status');
      }, 1500);
    } else {
      engineLine.hidden = true;
      if (st === 'ready') {
        if (!state.engineSeen) { state.engineSeen = true; dbApi.setSetting('engineSeen', true).catch(() => {}); }
        if (e1Shown) { e1Shown = false; clearBanner('e1'); }
      }
    }
    if (st === 'failed' && !job) showE1();
    if (job) updateTray();
  });

  function showE1() {
    e1Shown = true;
    const still = e1Fails >= 2;
    const node = showBanner({
      id: 'e1', kind: 'error', title: S.errors.E1.title, body: (still ? `${S.e1Still} ` : '') + S.errors.E1.body, focusIndex: 0,
      actions: [btn('Try again', 'btn--primary', retryEngine, 'e1-retry'), btn('Details', 'btn--tertiary', toggleE1Details, 'e1-details'), resetLink(still ? 'btn--secondary' : 'btn--tertiary')],
    });
    if (node) { $('#e1-details', node).setAttribute('aria-expanded', 'false'); $('#e1-retry', node).setAttribute('data-testid', 'e1-retry'); }
  }
  function toggleE1Details() {
    const b = $('#e1-details'); const node = $('.banner[data-id="e1"]', banners);
    let box = $('.details-box', node);
    if (box) { box.remove(); b.setAttribute('aria-expanded', 'false'); return; }
    box = detailsBox('E1');
    node.append(box); b.setAttribute('aria-expanded', 'true');
  }
  function detailsBox(code) {
    const text = `Code: ${code}. Time: ${new Date().toISOString()}. App: Color Palette Extractor.`;
    const p = el('p', { text });
    const copyBtn = btn('Copy details', 'btn--tertiary', async () => {
      try { await navigator.clipboard.writeText(text); announce('Details copied', 'status'); } catch { announce('Select the text to copy it.', 'status'); }
    });
    return el('div', { class: 'details-box' }, p, copyBtn);
  }
  function retryEngine() {
    e1Fails++;
    vision.restart();
    if (job && job.waitingE1) { job.waitingE1 = false; trayWorking(); run(job); }
    if (e1Fails >= 2) showE1Quiet();
  }
  function showE1Quiet() {
    const sp = bannerSpecs.find((b) => b.id === 'e1'); if (!sp) return;
    sp.body = `${S.e1Still} ${S.errors.E1.body}`;
    const node = $('.banner[data-id="e1"]', banners); if (node) $('.banner__body', node).textContent = sp.body;
  }

  // ---- working tray ---------------------------------------------------------------------------
  const STAGES = ['prepare', 'cluster', 'finish'];
  let lastLine = ''; let tW1b = 0; let tW3 = 0;
  function enterWorking() {
    clearAddError();
    const heard = engineLine.hidden ? '' : engineLine.textContent;
    engineLine.hidden = true;
    stageUrls.revokeAll(); res = null;
    showStage('working');
    $('#tray-img').src = job.previewUrl; $('#tray-img').alt = S.imgOrig(job.name);
    const sk = $('#tray-skeletons'); sk.replaceChildren();
    for (let i = 0; i < state.k; i++) sk.append(el('span', { class: 'skeleton tray__skel' }));
    trayWorking(heard);
    const t = job.token;
    clearTimeout(tW1b); clearTimeout(tW3);
    tW1b = setTimeout(() => { if (job && job.token === t && !job.stage && vision.state !== 'ready' && !state.engineSeen) updateTray(); }, 10000);
    tW3 = setTimeout(() => { if (job && job.token === t) { job.slow = true; updateTray(); } }, 8000);
  }
  function trayWorking(heard = '') {
    $('#tray-error').hidden = true; $('#tray-skeletons').hidden = false; trayBar.hidden = false;
    $('#tray-cancel').hidden = false; $('#tray-hint').hidden = false;
    job.error = null; job.waitingE1 = false; job.stage = null; lastLine = heard;
    updateTray();
  }
  function barSteps(stage) {
    const i = Math.max(0, STAGES.indexOf(stage));
    trayBar.className = 'progress'; trayBar.replaceChildren(
      ...STAGES.map((_, n) => el('span', { class: `progress__seg${n < i ? ' is-done' : n === i ? ' is-current' : ''}` })));
  }
  function updateTray() {
    if (!job || mode !== 'working' || job.error) return;
    const ready = vision.state === 'ready';
    let line; let sub = '';
    if (job.waitingE1) { line = S.waitingEngine; trayBar.className = 'progress progress--indeterminate'; trayBar.replaceChildren(); }
    else if (job.retrying) { line = S.retrying; sub = S.errors.E3.body; barSteps(job.stage || 'prepare'); }
    else if (!job.stage && !ready) {
      line = state.engineSeen ? S.engineWarm : S.engineWarmFirst; sub = S.w1Sub;
      if (!state.engineSeen && job.slowLoad) sub += ` ${S.w1b}`;
      trayBar.className = 'progress progress--indeterminate'; trayBar.replaceChildren();
    } else {
      line = S.stage[job.stage || 'prepare'] || S.stageDefault; barSteps(job.stage || 'prepare');
      if (job.slow) sub = S.w3;
    }
    if (!job.stage && !ready && !state.engineSeen && performance.now() - job.started > 10000) { job.slowLoad = true; if (!sub.includes(S.w1b)) sub += ` ${S.w1b}`; }
    trayLine.textContent = line; traySub.textContent = sub;
    if (line !== lastLine) { lastLine = line; announce(line, 'status'); }
  }

  $('#tray-cancel').addEventListener('click', () => cancelJob());
  function cancelJob(silent = false) {
    if (!job) return;
    const j = job; job = null; tokenCounter++;
    if (j.vjob) vision.cancel(j.vjob.id);
    clearTimeout(tW1b); clearTimeout(tW3);
    jobUrls.revokeAll();
    showStage('idle');
    showLatest().then(() => { if (!silent) { toast(S.cancelled, { say: S.cancelled }); focusAdd(); } });
  }
  function focusAdd() { ($('#add-btn').offsetParent ? $('#add-btn') : $('#add-another')).focus(); }

  // ---- the run ------------------------------------------------------------------------------------
  function startPhoto(blob, name) {
    const err = validate(blob);
    if (err) { showAddError(err); return; }
    jobUrls.revokeAll(); jobUrls = urlBag();
    job = { token: ++tokenCounter, blob, name, stage: null, started: performance.now(), previewUrl: jobUrls.make(blob), retried: false };
    enterWorking();
    run(job);
  }

  async function run(j, extra = {}) {
    const token = j.token;
    let bmp;
    try { bmp = await decodeBlob(j.blob); }
    catch {
      if (!job || job.token !== token) return;
      job = null; jobUrls.revokeAll(); showStage('idle'); showLatest(); showAddError('F3'); return;
    }
    if (!job || job.token !== token) { bmp.close(); return; }
    j.started = j.started || performance.now();
    j.k = state.k;
    let vjob;
    try {
      vjob = vision.extract(bmp, { k: j.k, ...extra, onProgress: (stage) => { if (job && job.token === token) { j.stage = STAGES.includes(stage) ? stage : 'cluster'; updateTray(); } } });
      j.vjob = vjob;
      const out = await vjob;
      if (!job || job.token !== token) return;
      onResult(j, out);
    } catch (e) {
      try { bmp.close(); } catch { /* transferred */ }
      if (!job || job.token !== token) return;
      onVisionError(j, e);
    }
  }

  function onVisionError(j, e) {
    const code = e && e.code;
    if (code === 'CANCELLED') return;
    if (code === 'E_NO_PIXELS') { clearTimeout(tW1b); clearTimeout(tW3); trayError(j, 'F5'); return; }   // D-009 C1b: F5 "No colors found", in the tray
    if (code === 'E1') {
      j.waitingE1 = true; updateTray();
      $('#tray-skeletons').hidden = false;
      showE1();
      return;
    }
    if (code === 'E3') {
      if (!j.retried) {
        j.retried = true; j.retrying = true; j.stage = null; updateTray();
        announce(`${S.errors.E3.title}. ${S.errors.E3.body}`, 'status');
        run(j, { maxSide: 160, resultMaxSide: 320 });
      } else trayError(j, 'E3b');
      return;
    }
    trayError(j, code === 'E2' ? 'E2' : 'E4');
  }

  function trayError(j, kind) {
    j.error = kind; j.retrying = false;
    const t = S.errors[kind];
    $('#tray-error-title').textContent = t.title; $('#tray-error-body').textContent = t.body;
    const retry = $('#tray-retry'); retry.textContent = t.retry;
    $('#tray-details').hidden = kind !== 'E4'; $('#tray-details-box').hidden = true; $('#tray-details').setAttribute('aria-expanded', 'false');
    $('#tray-details-text').textContent = `Code: ${kind === 'E3b' ? 'E3' : kind}. Time: ${new Date().toISOString()}. App: Color Palette Extractor.`;
    $('#tray-error').hidden = false; trayBar.hidden = true; $('#tray-skeletons').hidden = true; $('#tray-cancel').hidden = false;
    retry.focus(); alertAfterFocus(`${t.title}. ${t.body}`);
  }
  $('#tray-retry').addEventListener('click', () => {
    if (!job) return;
    if (job.error === 'E3b' || job.error === 'F5') { cancelJob(true); setTimeout(openPicker, 0); return; }
    const j = job; j.token = ++tokenCounter; j.retried = false; j.retrying = false; j.started = performance.now();
    trayWorking(); run(j);
  });
  $('#tray-details').addEventListener('click', () => {
    const b = $('#tray-details'); const box = $('#tray-details-box'); box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden));
  });
  $('#tray-details-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#tray-details-text').textContent); announce('Details copied', 'status'); } catch { announce('Select the text to copy it.', 'status'); }
  });

  // ---- result (D1), saving (D2, D5) --------------------------------------------------------------
  async function onResult(j, out) {
    clearTimeout(tW1b); clearTimeout(tW3);
    const colors = finalizePalette(out.palette, { mergeDeltaE: 8, minShare: 0.01 });
    let quantBlob;
    try { quantBlob = await resultPng(out.quantized); } catch { return trayError(j, 'E4'); }
    if (!job || job.token !== j.token) return;
    stageUrls = jobUrls; jobUrls = urlBag();
    res = { name: j.name, colors, blob: j.blob, quantized: out.quantized, quantBlob, createdAt: Date.now(), k: j.k, saved: false, entryId: null, shownAt: performance.now(), orig: j.previewUrl, saving: false };
    job = null;
    paintResult(res, stageUrls.make(quantBlob));
    showStage('result');
    cancelAnnouncements();          // D-010 F2: nothing from earlier stages may speak after this
    resultTitle.focus();            // D1: the heading carries the count and is the only announcement of the result
    saveResult(res);
  }

  function paintResult(r, quantUrl) {
    const n = r.colors.length;
    resultTitle.textContent = S.resultTitle(n);
    $('#result-caption').textContent = S.caption(r.name);
    $('#result-orig').src = r.orig; $('#result-orig').alt = S.imgOrig(r.name);
    $('#result-quant').src = quantUrl; $('#result-quant').alt = S.imgResult(n);
    paintSwatches();
    savedStrip.hidden = !(r.error);
  }
  function paintSwatches() {
    if (!res) return;
    renderPalette({ list: $('#result-swatches'), bar: $('#result-sharebar'), colors: res.colors, format: state.format });
  }

  let persistAsked = false;
  async function saveResult(r) {
    if (r.saving) return;
    r.saving = true; r.error = false;
    let id;
    try {
      const imgs = await prepareImages(r.blob, r.quantized, r.quantBlob);
      id = await dbApi.savePhotoWithPalette({ name: r.name, createdAt: r.createdAt, width: imgs.width, height: imgs.height,
        original: imgs.original, result: imgs.result, thumb: imgs.thumb, colors: r.colors, k: r.k });
    } catch (e) {
      r.saving = false; r.error = true;
      if (res !== r) return;
      savedStrip.hidden = false;
      if (e && e.code === 'S1') {
        showS1(() => $('#save-again').focus());
      } else { $('#save-again').focus(); alertAfterFocus(S.notSaved); }
      return;
    }
    r.saving = false; r.saved = true; r.entryId = id; r.error = false;
    if (res !== r) { await library.refresh(); return; }
    savedStrip.hidden = true;
    await library.refresh();
    const fast = performance.now() - r.shownAt < 1000;
    toast(S.savedToast);                                   // visible text; spoken only when the save was slow (D-010 F2)
    if (!fast) announce(S.savedPlain, 'status');
    if (!persistAsked) {
      persistAsked = true;
      try { if ((await dbApi.getSetting('persistGranted')) === undefined) await dbApi.requestPersist(); } catch { /* not critical */ }
    }
  }
  $('#save-again').addEventListener('click', () => { if (res) { savedStrip.hidden = true; saveResult(res); } });

  // newest entry as D1 (reload, after cancel, after the shown entry was deleted): no announcement, no focus move
  let showingLatest = false;
  async function showLatest() {
    if (showingLatest) return;
    const entries = library.entries;
    if (mode === 'working') return;
    if (mode === 'result' && res && (!res.entryId || entries.some((e) => e.id === res.entryId))) return;
    if (!entries.length) { if (mode === 'result') { stageUrls.revokeAll(); res = null; } showStage('idle'); return; }
    if (mode === 'result' && res && res.entryId === entries[0].id) return;
    showingLatest = true;
    try {
      const entry = await dbApi.getEntry(entries[0].id);
      if (!entry || mode === 'working') return;
      stageUrls.revokeAll();
      res = { name: entry.name, colors: entry.colors, saved: true, entryId: entry.id, saving: false };
      paintResult({ ...res, orig: stageUrls.make(entry.original) }, stageUrls.make(entry.result));
      showStage('result');
    } catch { showStage('idle'); } finally { showingLatest = false; }
  }
  async function onLibraryChanged() { await showLatest(); }

  $('#copy-all').addEventListener('click', () => { if (res) copyAll(res.colors, state.format, $('#copy-all-badge'), $('#copy-all').parentElement, $('#copy-all')); });

  // ---- S1 ------------------------------------------------------------------------------------------
  const s1 = $('#s1-dialog');
  let afterS1 = null;
  function showS1(after) { afterS1 = after || null; openModal(s1); $('#s1-title').focus(); }
  s1.addEventListener('close', () => { const f = afterS1; afterS1 = null; if (f) f(); });
  $('#s1-manage').addEventListener('click', () => { afterS1 = () => $('#library-title').focus(); s1.close(); });
  $('#s1-export').addEventListener('click', () => settings.exportBackup($('#s1-export')));

  // ---- U1 / U2 ------------------------------------------------------------------------------------
  function onBlocked() {
    showBanner({ id: 'u1', kind: 'warning', title: S.u1.title, body: S.u1.body, alert: true, actions: [resetLink()] });
  }
  function onVersionChange() {
    state.dead = true; u2 = true;
    showBanner({ id: 'u2', kind: 'info', title: S.u2.title, body: S.u2.body, focusIndex: 0, actions: [btn('Reload', 'btn--primary', () => location.reload())] });
    applyAddState();
  }

  // ---- modules ------------------------------------------------------------------------------------
  const library = createLibrary({
    db: dbApi, getFormat: () => state.format, showS1: () => showS1(), onChanged: onLibraryChanged,
  });
  state.countEntries = () => library.entries.length;
  const settings = createSettings({
    db: dbApi, state, showS1: () => showS1(),
    onFormatChange: () => { paintSwatches(); library.paintEntry(); },
    onImported: async () => { await library.refresh(); },
  });
  $('#settings-open').addEventListener('click', () => settings.open());
  const camera = createCamera({
    dialog: $('#camera-dialog'), getSetting: dbApi.getSetting, setSetting: dbApi.setSetting,
    onCapture: (blob, name) => startPhoto(blob, name), onChoosePhoto: () => openPicker(),
  });
  if (camera.available()) {
    for (const id of ['#camera-btn', '#camera-another']) { const b = $(id); b.hidden = false; b.addEventListener('click', guard(() => camera.open())); }
  }
  const homeImport = () => pickFile('application/json,.json', async (f) => {
    await settings.importFile(f);
    if (!$('#io-note').hidden) toast($('#io-note-text').textContent);
  });
  $('#import-home').addEventListener('click', homeImport);
  $('#empty-import').addEventListener('click', homeImport);

  // ---- start ---------------------------------------------------------------------------------------
  showStage('idle');
  window.__appReady = true;
  (async () => {
    dbMod.openDb({ onBlocked, onVersionChange, onClose: () => {} })
      .then(() => clearBanner('u1'))
      .catch(() => {});
    try {
      const [k, fmt, seen] = await Promise.all([dbApi.getSetting('k'), dbApi.getSetting('colorFormat'), dbApi.getSetting('engineSeen')]);
      if (k !== undefined) state.k = clampK(k);
      if (['hex', 'rgb', 'hsl'].includes(fmt)) state.format = fmt;
      state.engineSeen = !!seen;
    } catch { /* defaults */ }
    await library.refresh();
    await showLatest();
  })();
}
