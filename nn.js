// Neuronale Beat-Erkennung (Beat This!, MIT-Lizenz) als freiwilliger Download.
// Modelle liegen auf Hugging Face (festgeschriebene Version, Prüfsumme wird kontrolliert) und werden im Browser-Speicher
// (Cache Storage) abgelegt. Es werden nur die Modelldatei geladen, keine Daten von dir gesendet.
const COMMIT = '1677583e5382330c61ea206c5b84a1460f5cbe0a';
const BASE = `https://huggingface.co/openmirlab/beat-this-onnx/resolve/${COMMIT}/`;
export const MODELS = {
  final0: { label: 'Genau', file: 'beat_this_final0.onnx', bytes: 83164295, sha: '44405c59fe2448e89bada9b2aba865268f510a4e7643cec91023fdf92497981d', note: 'beste Genauigkeit, braucht viel Arbeitsspeicher und Zeit' },
  small0: { label: 'Schnell', file: 'beat_this_small0.onnx', bytes: 10557237, sha: '74b5d843cf6ace5fd67045b3fa3825a1ed1d4c04ccc6063631484efa2455846d', note: 'fast so genau, deutlich schneller und sparsamer' },
};
const CACHE = 'openfret-nn-v1';
const key = id => new Request(new URL(`./nn/${MODELS[id].file}`, location.href).href);
export const mb = b => (b / 1048576).toFixed(b > 20e6 ? 0 : 1).replace('.', ',') + ' MB';
// Mit Zeitlimit: in manchen Browsern (privater Modus, gesperrter Speicher) hängt die Cache-API, dann darf die App nicht warten
export async function nnHas(id) {
  const inCache = async () => { try { return !!(await (await caches.open(CACHE)).match(key(id))); } catch { return false; } };
  if (await Promise.race([inCache(), new Promise(r => setTimeout(() => r(null), 4000))])) return true;
  const b = await Promise.race([idbGet(id), new Promise(r => setTimeout(() => r(null), 4000))]);
  return !!(b && b.byteLength === MODELS[id].bytes);
}
export async function nnRemove(id) { try { await (await caches.open(CACHE)).delete(key(id)); } catch {} try { await idbDo('readwrite', st => st.delete(id)); } catch {} }
// Zweite Ablage in IndexedDB: iOS räumt die Cache API eher auf, IndexedDB bleibt meist erhalten. Fehlt ein Eintrag im Cache, wird er von dort wiederhergestellt.
let ndb = null;
const idb = () => ndb || (ndb = new Promise((ok, no) => { const r = indexedDB.open('openfret-nn', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const idbDo = async (mode, fn) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('m', mode); let out; const q = fn(t.objectStore('m')); if (q) q.onsuccess = () => { out = q.result; }; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error); }); };
const idbGet = id => idbDo('readonly', st => st.get(id)).catch(() => null);
async function nnBuf(id) {
  try { const hit = await (await caches.open(CACHE)).match(key(id)); if (hit) { const b = await hit.arrayBuffer(); if (b.byteLength === MODELS[id].bytes) return b; } } catch {}
  const b = await idbGet(id);
  if (b && b.byteLength === MODELS[id].bytes) { try { await (await caches.open(CACHE)).put(key(id), new Response(new Blob([b]), { headers: { 'content-type': 'application/octet-stream' } })); } catch {} return b; }
  return null;
}
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

export async function nnDownload(id, onProgress, signal) {
  const m = MODELS[id], res = await fetch(BASE + m.file, { signal });
  if (!res.ok) throw new Error('Download fehlgeschlagen (' + res.status + ')');
  const total = +res.headers.get('content-length') || m.bytes, reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress && onProgress(Math.min(1, got / total)); }
  const blob = new Blob(parts), buf = await blob.arrayBuffer();
  if (buf.byteLength !== m.bytes || hex(await crypto.subtle.digest('SHA-256', buf)) !== m.sha) throw new Error('Prüfsumme stimmt nicht, Datei verworfen');
  let ok = false;
  try { await (await caches.open(CACHE)).put(key(id), new Response(blob, { headers: { 'content-type': 'application/octet-stream' } })); ok = true; } catch {}
  try { await idbDo('readwrite', st => st.put(buf, id)); ok = true; } catch {}
  if (!ok) throw new Error('Speichern nicht möglich (Speicher voll?)');
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch {} // Speicher als dauerhaft anfragen, damit iOS ihn nicht aufräumt
}

// Audio auf 22050 Hz Mono bringen (Mittel aus allen Kanälen, wie im Original)
async function toMono22k(blob) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new Ctx(1, 1, 22050), data = await blob.arrayBuffer();
  const buf = await new Promise((ok, no) => { const r = c.decodeAudioData(data, ok, no); if (r && r.then) r.then(ok, no); });
  const n = buf.length, out = new Float32Array(n), chs = [...Array(buf.numberOfChannels).keys()].map(k => buf.getChannelData(k));
  for (let i = 0; i < n; i++) { let v = 0; for (const ch of chs) v += ch[i]; out[i] = v / chs.length; }
  return out;
}

// Liefert { beats, downs } in Sekunden. cancel() bricht ab.
export function nnDetect(blob, id, onProgress) {
  let worker = null, dead = false, rejectAll = null;
  const promise = (async () => {
    const mbuf = await nnBuf(id); if (!mbuf) throw new Error('Modell nicht geladen');
    const [model, pcm] = [mbuf, await toMono22k(blob)];
    return new Promise((ok, no) => {
      rejectAll = no;
      if (dead) return no(new Error('abgebrochen'));
      worker = new Worker(new URL('./beatnn-worker.js?v=67', import.meta.url));
      worker.onmessage = e => { const d = e.data; if (d.type === 'progress') onProgress && onProgress(d.p, d.stage); else { worker.terminate(); d.type === 'done' ? ok(d) : no(new Error(d.error)); } };
      worker.onerror = e => { worker.terminate(); no(new Error(e.message || 'Worker-Fehler')); };
      worker.postMessage({ pcm, model, base: new URL('./', import.meta.url).href }, [pcm.buffer, model]);
    });
  })();
  return { promise, cancel() { dead = true; if (worker) worker.terminate(); if (rejectAll) rejectAll(new Error('abgebrochen')); } };
}

export async function nnPersisted() { try { return !!(navigator.storage && navigator.storage.persisted && await navigator.storage.persisted()); } catch { return false; } }
