// db.js - the palette library (contract C4, docs/decisions.md D-001).
// IndexedDB database 'palette-library', version 1. UI code never touches indexedDB directly.
//
// Rules (knowledge/indexeddb-expert, docs/03-indexeddb-storage.md):
// - Schema changes only in onupgradeneeded, branched on oldVersion. Never edit a released branch.
// - Prepare every Blob/value BEFORE opening a transaction; never await other work inside one
//   (the transaction auto-commits -> InvalidStateError / TransactionInactiveError).
// - One logical change = one transaction; resolve on tx.oncomplete.
// - Inside tx.onerror read event.target.error (tx.error is still null there).
// - Storage failures become DbError with a code the UI maps to copy IDs:
//   S1 quota full | U1 upgrade blocked by another tab | U2 newer version opened elsewhere
//   VERSION stored DB is newer than this code (reload) | TOO_LARGE import file over 200 MB
//   UNKNOWN anything else (including 'not a library export').

export const DB_NAME = 'palette-library';
export const DB_VERSION = 1;
export const HISTORY_CAP = 500;
const EXPORT_FORMAT = 'palette-library-export';

export class DbError extends Error {
  /** @param {'S1'|'U1'|'U2'|'VERSION'|'UNKNOWN'} code */
  constructor(code, message, cause) {
    super(message || code);
    this.name = 'DbError';
    this.code = code;
    if (cause) this.cause = cause;
  }
}

/** Map any thrown/DOM error to a DbError. */
export function toDbError(err) {
  if (err instanceof DbError) return err;
  const name = err && err.name;
  if (name === 'QuotaExceededError') return new DbError('S1', 'Storage is full.', err);
  if (name === 'VersionError') return new DbError('VERSION', 'The stored library is newer than this page.', err);
  return new DbError('UNKNOWN', (err && err.message) || 'Storage error.', err);
}

// ---- connection -----------------------------------------------------------------------------

let current = null;        // { db } of the shared default connection
let opening = null;        // Promise for the connection being opened
let handlers = {};         // { onBlocked, onVersionChange, onClose } of the shared connection

function upgrade(db, oldVersion) {
  if (oldVersion < 1) {
    const photos = db.createObjectStore('photos', { keyPath: 'id' });
    photos.createIndex('createdAt', 'createdAt');
    photos.createIndex('name', 'name');
    const palettes = db.createObjectStore('palettes', { keyPath: 'id' });
    palettes.createIndex('photoId', 'photoId', { unique: true });
    palettes.createIndex('createdAt', 'createdAt');
    db.createObjectStore('settings', { keyPath: 'key' });
    const history = db.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
    history.createIndex('at', 'at');
  }
  // if (oldVersion < 2) { ...add here; use the upgrade transaction for existing data... }
}

function openRaw(name, version, { onBlocked, onVersionChange, onClose } = {}) {
  return new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open(name, version); } catch (e) { reject(toDbError(e)); return; }
    req.onupgradeneeded = (e) => upgrade(req.result, e.oldVersion);
    req.onblocked = () => onBlocked?.(new DbError('U1', 'Another tab still uses an older version of the library.'));
    req.onerror = () => reject(toDbError(req.error));
    req.onsuccess = () => {
      const db = req.result;
      // Another tab wants a newer version (or deleteDatabase): close so it is not blocked.
      db.onversionchange = () => {
        db.close();
        if (current && current.db === db) current = null;
        onVersionChange?.(new DbError('U2', 'A newer version of the app was opened in another tab.'));
      };
      // Unexpected close (storage cleared, browser shutdown).
      db.onclose = () => {
        if (current && current.db === db) current = null;
        onClose?.();
      };
      resolve(db);
    };
  });
}

/**
 * Open (or return) the library connection. `onBlocked(DbError U1)` fires when another tab keeps an
 * older version open; the promise stays pending and resolves when that tab closes.
 * `onVersionChange(DbError U2)` fires when this connection had to close for a newer version.
 * NOTE: handlers are taken from the FIRST caller only; later calls reuse the shared connection and
 * its handlers. Register them once, at app start.
 * Options `name` / `version` exist for tests (migration fixtures); a custom name returns a private,
 * uncached connection.
 */
export function openDb({ onBlocked, onVersionChange, onClose, name = DB_NAME, version = DB_VERSION } = {}) {
  if (name !== DB_NAME) return openRaw(name, version, { onBlocked, onVersionChange, onClose });
  if (current) return Promise.resolve(current.db);
  if (opening) return opening;
  handlers = { onBlocked, onVersionChange, onClose };
  opening = openRaw(DB_NAME, version, handlers)
    .then((db) => { current = { db }; return db; })
    .finally(() => { opening = null; });
  return opening;
}

/** Close the shared connection (also used before reset). */
export function closeDb() {
  if (current) { current.db.close(); current = null; }
  // A connection still being opened closes as soon as it arrives (it would block deleteDatabase).
  if (opening) opening.then((db) => { db.close(); if (current && current.db === db) current = null; }, () => {});
}

const getDb = () => openDb(handlers);

// ---- helpers --------------------------------------------------------------------------------

/** Run a transaction; `work(tx, collect)` places requests synchronously. Resolves on complete. */
function run(mode, stores, work) {
  return getDb().then((db) => new Promise((resolve, reject) => {
    let tx, result;
    try {
      tx = db.transaction(stores, mode);
      tx.oncomplete = () => resolve(result);
      tx.onerror = (e) => reject(toDbError(e.target && e.target.error ? e.target.error : tx.error));
      tx.onabort = () => reject(toDbError(tx.error));
      work(tx, (v) => { result = v; });
    } catch (e) {
      try { tx && tx.abort(); } catch { /* already finished */ }
      reject(toDbError(e));
    }
  }));
}

const isBlob = (b) => typeof Blob !== 'undefined' && b instanceof Blob;

function trimHistory(store) {
  store.count().onsuccess = (e) => {
    let extra = e.target.result - HISTORY_CAP;
    if (extra <= 0) return;
    store.openCursor().onsuccess = (ev) => {      // key order = oldest first
      const c = ev.target.result;
      if (c && extra-- > 0) { c.delete(); c.continue(); }
    };
  };
}

// ---- library API ----------------------------------------------------------------------------

/** Save photo + palette + history entry in ONE readwrite transaction. Returns the new id. */
export function savePhotoWithPalette({ name, createdAt, width, height, original, result, thumb, colors, k } = {}) {
  for (const [label, b] of [['original', original], ['result', result], ['thumb', thumb]]) {
    if (!isBlob(b)) return Promise.reject(new DbError('UNKNOWN', `${label} must be a Blob.`));
  }
  if (!Array.isArray(colors)) return Promise.reject(new DbError('UNKNOWN', 'colors must be an array.'));
  const id = crypto.randomUUID();
  const at = Number.isFinite(createdAt) ? createdAt : Date.now();
  const photo = { id, name: String(name ?? 'Untitled'), createdAt: at, width, height, original, result, thumb };
  const palette = { id: crypto.randomUUID(), photoId: id, createdAt: at, colors, k };
  return run('readwrite', ['photos', 'palettes', 'history'], (tx) => {
    tx.objectStore('photos').add(photo);
    tx.objectStore('palettes').add(palette);
    const history = tx.objectStore('history');
    history.add({ at: Date.now(), type: 'save', photoId: id });
    trimHistory(history);
  }).then(() => id);
}

/** Newest first, no big Blobs: [{id, name, createdAt, thumb, colors}]. Optional {limit, offset}. */
export function listEntries({ limit = Infinity, offset = 0 } = {}) {
  return run('readonly', ['photos', 'palettes'], (tx, set) => {
    const entries = [];
    const byPhoto = new Map();
    tx.objectStore('palettes').openCursor().onsuccess = (e) => {
      const c = e.target.result;
      if (c) { byPhoto.set(c.value.photoId, c.value); c.continue(); }
    };
    let skipped = false;
    tx.objectStore('photos').index('createdAt').openCursor(null, 'prev').onsuccess = (e) => {
      const c = e.target.result;
      if (!c) return;
      if (offset > 0 && !skipped) { skipped = true; c.advance(offset); return; }
      if (entries.length >= limit) return;
      const p = c.value;
      entries.push({ id: p.id, name: p.name, createdAt: p.createdAt, thumb: p.thumb, colors: [] });
      c.continue();
    };
    set({ entries, byPhoto });
  }).then(({ entries, byPhoto }) => {
    for (const en of entries) en.colors = byPhoto.get(en.id)?.colors ?? [];
    return entries;
  });
}

/** One entry with its Blobs, or null: {id,name,createdAt,width,height,original,result,thumb,colors,k}. */
export function getEntry(id) {
  return run('readonly', ['photos', 'palettes'], (tx, set) => {
    let photo, palette;
    tx.objectStore('photos').get(id).onsuccess = (e) => { photo = e.target.result; };
    tx.objectStore('palettes').index('photoId').get(id).onsuccess = (e) => {
      palette = e.target.result;
      set(photo ? { ...photo, colors: palette?.colors ?? [], k: palette?.k, paletteId: palette?.id } : null);
    };
  });
}

/** Delete photo + palette together and append a 'delete' history record, all in one transaction. Resolves true if the photo existed. */
export function deleteEntry(id) {
  return run('readwrite', ['photos', 'palettes', 'history'], (tx, set) => {
    const photos = tx.objectStore('photos');
    const palettes = tx.objectStore('palettes');
    photos.getKey(id).onsuccess = (e) => {
      const existed = e.target.result !== undefined;
      set(existed);
      if (!existed) return;
      photos.delete(id);
      palettes.index('photoId').getKey(id).onsuccess = (ev) => {
        if (ev.target.result !== undefined) palettes.delete(ev.target.result);
      };
      tx.objectStore('history').add({ at: Date.now(), type: 'delete', photoId: id });
    };
  });
}

/**
 * Undo a delete: put back an entry exactly as getEntry(id) returned it (same ids, same Blobs) plus a
 * 'restore' history row, in ONE readwrite transaction. Resolves with the id on complete.
 */
export function restoreEntry(entry) {
  const e = entry || {};
  for (const [label, b] of [['original', e.original], ['result', e.result], ['thumb', e.thumb]]) {
    if (!isBlob(b)) return Promise.reject(new DbError('UNKNOWN', `${label} must be a Blob.`));
  }
  if (typeof e.id !== 'string' || !Array.isArray(e.colors)) return Promise.reject(new DbError('UNKNOWN', 'Not an entry from getEntry().'));
  const { colors, k, paletteId, ...photo } = e;
  const palette = { id: paletteId || crypto.randomUUID(), photoId: e.id, createdAt: e.createdAt, colors, k };
  return run('readwrite', ['photos', 'palettes', 'history'], (tx) => {
    tx.objectStore('photos').put(photo);
    const pl = tx.objectStore('palettes');
    pl.index('photoId').getKey(e.id).onsuccess = (ev) => {
      const key = ev.target.result;
      if (key !== undefined && key !== palette.id) pl.delete(key);
      pl.put(palette);
    };
    const history = tx.objectStore('history');
    history.add({ at: Date.now(), type: 'restore', photoId: e.id });
    trimHistory(history);
  }).then(() => e.id);
}

export function getSetting(key) {
  return run('readonly', ['settings'], (tx, set) => {
    tx.objectStore('settings').get(key).onsuccess = (e) => set(e.target.result ? e.target.result.value : undefined);
  });
}

export function setSetting(key, value) {
  return run('readwrite', ['settings'], (tx) => { tx.objectStore('settings').put({ key, value }); }).then(() => undefined);
}

// ---- storage info ---------------------------------------------------------------------------

/** {usage, quota, persisted} in bytes; fields are null where the browser has no API. */
export async function estimateStorage() {
  const s = navigator.storage;
  const est = s?.estimate ? await s.estimate() : {};
  const persisted = s?.persisted ? await s.persisted() : null;
  return { usage: est.usage ?? null, quota: est.quota ?? null, persisted };
}

/** Ask for persistent storage (call after the first successful save). Result is kept in settings. */
export async function requestPersist() {
  const granted = navigator.storage?.persist ? await navigator.storage.persist() : false;
  try { await setSetting('persistGranted', granted); } catch { /* not critical */ }
  return granted;
}

// ---- export / import ------------------------------------------------------------------------

const blobToB64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve({ type: blob.type, data: String(r.result).slice(String(r.result).indexOf(',') + 1) });
  r.onerror = () => reject(new DbError('UNKNOWN', 'Could not read an image.', r.error));
  r.readAsDataURL(blob);
});

function b64ToBlob({ type, data }) {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Whole library as one JSON Blob (images base64-encoded). Read in one tx, encoded outside it. */
export async function exportLibrary() {
  const snap = await run('readonly', ['photos', 'palettes', 'settings'], (tx, set) => {
    const out = {};
    tx.objectStore('photos').getAll().onsuccess = (e) => { out.photos = e.target.result; };
    tx.objectStore('palettes').getAll().onsuccess = (e) => { out.palettes = e.target.result; };
    tx.objectStore('settings').getAll().onsuccess = (e) => { out.settings = e.target.result; set(out); };
  });
  const photos = [];
  for (const p of snap.photos) {
    photos.push({
      ...p,
      original: await blobToB64(p.original),
      result: await blobToB64(p.result),
      thumb: await blobToB64(p.thumb),
    });
  }
  const doc = { format: EXPORT_FORMAT, version: 1, exportedAt: Date.now(), photos, palettes: snap.palettes, settings: snap.settings };
  return new Blob([JSON.stringify(doc)], { type: 'application/json' });
}

export const IMPORT_MAX_BYTES = 200 * 1024 * 1024;
const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
const IMG_TYPE = /^image\/(jpeg|png|webp)$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isNum3 = (v, lo, hi) => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && n >= lo && n <= hi);

function cleanImage(v) {
  if (!isObj(v) || typeof v.type !== 'string' || !IMG_TYPE.test(v.type) || typeof v.data !== 'string'
      || v.data.length % 4 !== 0 || !B64.test(v.data)) return null;
  try { return b64ToBlob(v); } catch { return null; }
}

function cleanColor(c) {
  if (!isObj(c) || typeof c.hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(c.hex) || !isNum3(c.rgb, 0, 255)
      || typeof c.share !== 'number' || !(c.share >= 0 && c.share <= 1)) return null;
  const out = { hex: c.hex.toLowerCase(), rgb: c.rgb.slice(), share: c.share };
  if (isNum3(c.lab, -200, 200)) out.lab = c.lab.slice();
  if (isNum3(c.hsl, 0, 360)) out.hsl = c.hsl.slice();
  if (typeof c.name === 'string' && c.name.length <= 64) out.name = c.name;
  if (c.textColor === '#000000' || c.textColor === '#ffffff') out.textColor = c.textColor;
  if (typeof c.contrast === 'number' && c.contrast >= 1 && c.contrast <= 21) out.contrast = c.contrast;
  return out;
}

function cleanPalette(p, photoIds) {
  if (!isObj(p) || !isStr(p.id, 100) || !isStr(p.photoId, 100) || !photoIds.has(p.photoId)
      || !Number.isFinite(p.createdAt) || !isInt(p.k, 1, 64) || !Array.isArray(p.colors)
      || p.colors.length < 1 || p.colors.length > 64) return null;
  const colors = p.colors.map(cleanColor);
  if (colors.some((c) => c === null)) return null;
  return { id: p.id, photoId: p.photoId, createdAt: p.createdAt, colors, k: p.k };
}

function cleanPhoto(p) {
  if (!isObj(p) || !isStr(p.id, 100) || typeof p.name !== 'string' || p.name.length > 255 || !Number.isFinite(p.createdAt)
      || !(p.width == null || isInt(p.width, 1, 100000)) || !(p.height == null || isInt(p.height, 1, 100000))) return null;
  const original = cleanImage(p.original), result = cleanImage(p.result), thumb = cleanImage(p.thumb);
  if (!original || !result || !thumb) return null;
  return { id: p.id, name: p.name, createdAt: p.createdAt, width: p.width, height: p.height, original, result, thumb };  // width/height may be absent (older saves)
}

const SETTING_RULES = {
  k: (v) => isInt(v, 3, 10),
  colorFormat: (v) => v === 'hex' || v === 'rgb' || v === 'hsl',
  cameraPrimed: (v) => typeof v === 'boolean',
  persistGranted: (v) => typeof v === 'boolean',
  engineSeen: (v) => typeof v === 'boolean',
};

/**
 * Merge an exported file into the library (same ids are overwritten). Only known, type-checked fields
 * are copied; a photo whose data is malformed, or that has no valid palette, is skipped as a pair.
 * Files over IMPORT_MAX_BYTES (200 MB) are rejected with DbError code 'TOO_LARGE'; a file that is not
 * an export is 'UNKNOWN'. Returns {photos, palettes, skipped} (counts; skipped = photos + orphan palettes dropped).
 */
export async function importLibrary(blob) {
  if (!isBlob(blob)) throw new DbError('UNKNOWN', 'That file is not a library export.');
  if (blob.size > IMPORT_MAX_BYTES) throw new DbError('TOO_LARGE', 'That file is too large to import.');
  let doc;
  try { doc = JSON.parse(await blob.text()); } catch (e) { throw new DbError('UNKNOWN', 'That file is not a library export.', e); }
  if (!isObj(doc) || doc.format !== EXPORT_FORMAT || doc.version !== 1 || !Array.isArray(doc.photos) || !Array.isArray(doc.palettes)) {
    throw new DbError('UNKNOWN', 'That file is not a library export.');
  }
  const cleanPhotos = new Map();
  let skipped = 0;
  for (const raw of doc.photos) {
    const ph = cleanPhoto(raw);
    if (ph) cleanPhotos.set(ph.id, ph); else skipped++;
  }
  const ids = new Set(cleanPhotos.keys());
  const palettes = new Map();                           // by photoId: one palette per photo
  for (const raw of doc.palettes) {
    const pal = cleanPalette(raw, ids);
    if (pal) palettes.set(pal.photoId, pal); else skipped++;
  }
  const photos = [...cleanPhotos.values()].filter((ph) => {
    if (palettes.has(ph.id)) return true;
    skipped++; return false;
  });
  const keep = new Set(photos.map((ph) => ph.id));
  const pals = [...palettes.values()].filter((pal) => keep.has(pal.photoId));
  const settings = [];
  for (const s of Array.isArray(doc.settings) ? doc.settings : []) {
    if (isObj(s) && typeof s.key === 'string' && Object.hasOwn(SETTING_RULES, s.key) && SETTING_RULES[s.key](s.value)) {
      settings.push({ key: s.key, value: s.value });
    }
  }
  await run('readwrite', ['photos', 'palettes', 'settings', 'history'], (tx) => {
    const ps = tx.objectStore('photos');
    photos.forEach((p) => ps.put(p));
    const pl = tx.objectStore('palettes');
    // The photoId index is unique: drop a palette with another id for the same photo, then put.
    pals.forEach((p) => {
      pl.index('photoId').getKey(p.photoId).onsuccess = (e) => {
        const key = e.target.result;
        if (key !== undefined && key !== p.id) pl.delete(key);
        pl.put(p);
      };
    });
    const st = tx.objectStore('settings');
    settings.forEach((s) => st.put(s));
    tx.objectStore('history').add({ at: Date.now(), type: 'import', photoId: null });
  });
  return { photos: photos.length, palettes: pals.length, skipped };
}

// ---- reset ----------------------------------------------------------------------------------

/**
 * Close this tab's connection and delete the whole database. `onBlocked(DbError U1)` fires when
 * other tabs still hold connections (they get versionchange and should close; the delete finishes
 * then). Resolves when the delete succeeded. The caller reloads the page afterwards.
 */
export async function resetAppData({ onBlocked } = {}) {
  if (opening) await opening.catch(() => {});
  closeDb();
  return new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.deleteDatabase(DB_NAME); } catch (e) { reject(toDbError(e)); return; }
    req.onblocked = () => onBlocked?.(new DbError('U1', 'Other tabs of this app are still open.'));
    req.onsuccess = () => resolve();
    req.onerror = () => reject(toDbError(req.error));
  });
}
