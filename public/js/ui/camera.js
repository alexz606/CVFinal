// Camera sheet (C1-C7). Never asks at launch; stops every track on every exit (flow spec section 7).
import { $, el, cameraName } from './dom.js';
import { announce, openModal } from './announce.js';
import { S } from './strings.js';

export function createCamera({ dialog, getSetting, setSetting, onCapture, onChoosePhoto }) {
  const title = $('#camera-title'); const bodyEl = $('#camera-body');
  const view = $('#camera-view'); const video = $('#camera-video'); const actions = $('#camera-actions');
  let stream = null;
  let gen = 0;   // invalidates an in-flight getUserMedia when the sheet closed meanwhile

  const available = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  function stop() {
    gen++;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }
  dialog.addEventListener('close', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden && dialog.open) { stop(); dialog.close(); } });
  window.addEventListener('pagehide', stop);

  const btn = (text, cls, fn, id) => el('button', { type: 'button', class: `btn ${cls}`, id, onclick: fn, text });

  function render({ heading, body, buttons, live = false, focus = 'title' }) {
    title.textContent = heading; bodyEl.textContent = body || '';
    bodyEl.hidden = !body;
    view.hidden = !live;
    actions.replaceChildren(...buttons);
    const target = focus === 'title' ? title : actions.querySelector(focus);
    (target || title).focus();
  }

  function choose() { dialog.close(); onChoosePhoto(); }
  const tryAgain = () => start();

  function errorState(err) {
    const n = err && err.name;
    const choosePrimary = [btn('Choose a photo instead', 'btn--primary', choose), btn('Try again', 'btn--tertiary', tryAgain)];
    if (n === 'NotAllowedError' || n === 'SecurityError') return render({ heading: S.camera.denied.title, body: S.camera.denied.body, buttons: choosePrimary });
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return render({ heading: S.camera.none.title, body: S.camera.none.body, buttons: [btn('Choose a photo instead', 'btn--primary', choose)] });
    if (n === 'NotReadableError' || n === 'TrackStartError') return render({ heading: S.camera.busy.title, body: S.camera.busy.body, buttons: [btn('Try again', 'btn--primary', tryAgain), btn('Choose a photo instead', 'btn--tertiary', choose)] });
    return render({ heading: S.camera.other.title, body: S.camera.other.body, buttons: choosePrimary });
  }

  async function start() {
    const my = ++gen;
    render({ heading: S.camera.starting, buttons: [btn('Cancel', 'btn--secondary', () => dialog.close(), 'camera-cancel')], focus: '#camera-cancel' });
    announce(S.camera.starting, 'status');
    let s;
    try {
      try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
      catch (e) {
        if (e && e.name === 'OverconstrainedError') s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        else throw e;
      }
    } catch (e) { if (my === gen && dialog.open) errorState(e); return; }
    if (my !== gen || !dialog.open) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    try {
      video.srcObject = s;
      await video.play();
    } catch (e) { stop(); errorState(e); return; }
    render({
      heading: 'Take photo', body: S.camera.hint, live: true, focus: '#camera-shutter',
      buttons: [
        btn('Take photo', 'btn--shutter', capture, 'camera-shutter'),
        btn('Cancel', 'btn--secondary', () => dialog.close(), 'camera-cancel'),
        btn('Choose a photo instead', 'btn--tertiary', choose),
      ],
    });
    $('#camera-shutter').setAttribute('data-testid', 'camera-shutter');
  }

  async function capture() {
    try {
      const c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/jpeg', 0.9));
      stop();
      dialog.close();
      onCapture(blob, cameraName());
    } catch (e) { stop(); errorState(e); }
  }

  async function open() {
    if (!available()) return;
    let perm = 'prompt';
    try { perm = (await navigator.permissions.query({ name: 'camera' })).state; } catch { /* UNVERIFIED support: treat as prompt */ }
    openModal(dialog);
    if (perm === 'denied') return errorState({ name: 'NotAllowedError' });
    let primed = false;
    try { primed = !!(await getSetting('cameraPrimed')); } catch { /* ignore */ }
    if (perm === 'granted' || primed) return start();
    render({
      heading: S.camera.primeTitle, body: S.camera.primeBody,
      buttons: [
        btn('Continue', 'btn--primary', async () => { try { await setSetting('cameraPrimed', true); } catch { /* ignore */ } start(); }),
        btn('Not now', 'btn--tertiary', () => dialog.close()),
      ],
    });
  }

  return { open, available, stop };
}
