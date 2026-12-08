// Speicher: alles bleibt auf dem Gerät. Songs und Dateien in IndexedDB, Einstellungen in localStorage.
'use strict';

const DB_NAME = 'openfret', DB_VER = 1;
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('songs')) d.createObjectStore('songs', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('files')) d.createObjectStore('files', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode), s = t.objectStore(store);
    let out; const r = fn(s);
    if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => rej(t.error || new Error('Speichern abgebrochen (Speicher voll oder gesperrt?)'));
  });
}
export const songs = {
  all: () => tx('songs', 'readonly', s => s.getAll()),
  get: id => tx('songs', 'readonly', s => s.get(id)),
  put: song => tx('songs', 'readwrite', s => s.put({ ...song, updatedAt: Date.now() })),
  del: id => tx('songs', 'readwrite', s => s.delete(id)),
  clear: () => tx('songs', 'readwrite', s => s.clear()),
};
// Dateien werden als ArrayBuffer abgelegt: iOS-Safari bricht beim Speichern von Blobs in IndexedDB oft ab.
// Ältere Einträge mit Blob werden weiter gelesen.
const toRec = async f => { if (!(f.blob instanceof Blob)) return f; const { blob, ...r } = f; return { ...r, buf: await blob.arrayBuffer(), type: f.type || blob.type }; };
const fromRec = r => (r && r.buf ? { ...r, blob: new Blob([r.buf], { type: r.type || '' }) } : r);
export const files = {
  all: async () => (await tx('files', 'readonly', s => s.getAll())).map(fromRec),
  count: () => tx('files', 'readonly', s => s.count()), // nur zählen, ohne die Dateien zu laden
  get: async id => fromRec(await tx('files', 'readonly', s => s.get(id))),
  put: async f => { const r = await toRec(f); return tx('files', 'readwrite', s => s.put(r)); },
  del: id => tx('files', 'readwrite', s => s.delete(id)),
  clear: () => tx('files', 'readwrite', s => s.clear()),
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const DEFAULTS = { theme: 'system', instrument: 'guitar', german: true, lefty: false, fontSize: 16, tuning: 'guitar-standard', bpm: 90, beats: 4, sub: 1, accentBeat: true, accent: 'indigo', a4: 440, sound: 'click' };
export const settings = {
  get() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('of:settings') || '{}') }; } catch { return { ...DEFAULTS }; } },
  set(patch) { const s = { ...this.get(), ...patch }; localStorage.setItem('of:settings', JSON.stringify(s)); return s; },
  reset() { localStorage.removeItem('of:settings'); },
};

export function persist() { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
export async function usage() {
  if (!navigator.storage || !navigator.storage.estimate) return null;
  try { return await navigator.storage.estimate(); } catch { return null; }
}

// ---------- Sicherung ----------
const b64 = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.readAsDataURL(blob); });
function unb64(s, type) { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type }); }

export async function exportBackup(withFiles) {
  const out = { app: 'OpenFret', version: 1, date: new Date().toISOString(), settings: settings.get(), songs: await songs.all(), files: [] };
  if (withFiles) for (const f of await files.all()) out.files.push({ id: f.id, name: f.name, type: f.type, size: f.size, data: await b64(f.blob) });
  else out.songs = out.songs.map(s => ({ ...s, fileId: null, tracks: [] }));
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}

export async function importBackup(file) {
  const j = JSON.parse(await file.text());
  if (j.app !== 'OpenFret') throw new Error('Das ist keine OpenFret-Sicherung.');
  for (const f of j.files || []) await files.put({ id: f.id, name: f.name, type: f.type, size: f.size, blob: unb64(f.data, f.type) });
  for (const s of j.songs || []) await songs.put(s);
  if (j.settings) settings.set(j.settings);
  return { songs: (j.songs || []).length, files: (j.files || []).length };
}
