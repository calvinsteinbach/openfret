// Bibliothek: Startsongs und eigene Songs, Akkorddatenbank
import * as M from './music.js?v=72';
import { PD_SONGS } from './songs.js?v=72';
import { songs as songDb } from './store.js?v=72';

export let chordDb = null;
export const chordDbReady = fetch('./chords.json').then(r => r.json()).then(j => (chordDb = j));
// ---------- Bibliothek ----------
// Startsongs + eigene Songs aus IndexedDB. Ein eigener Eintrag mit gleicher ID überschreibt den Startsong.
export async function library() {
  const own = await songDb.all();
  const byId = new Map(own.map(s => [s.id, s]));
  const out = [];
  for (const p of PD_SONGS) {
    const o = byId.get(p.id); byId.delete(p.id);
    if (o && o.deleted) continue;
    out.push(enrich({ ...p, builtin: true, kind: 'chordpro', ...(o || {}) }));
  }
  for (const s of byId.values()) if (!s.deleted) out.push(enrich(s));
  return out;
}
function enrich(s) {
  if (s.kind === 'chordpro' || s.kind === 'text' || !s.kind) {
    const p = M.parseSong(s.text || '');
    s.title = s.title || p.meta.title || 'Ohne Titel';
    s.artist = s.artist ?? p.meta.artist ?? '';
    s.hasTab = s.hasTab ?? p.lines.some(l => l.type === 'tab');
  }
  s.title = s.title || 'Ohne Titel';
  return s;
}
export async function getSong(id) {
  const p = PD_SONGS.find(x => x.id === id), o = await songDb.get(id);
  if (!p && !o) return null;
  return enrich({ ...(p ? { ...p, builtin: true, kind: 'chordpro' } : {}), ...(o || {}) });
}
export async function saveSong(s) {
  const { builtin, hasTab, ...rest } = s;
  if (builtin) {
    const orig = PD_SONGS.find(x => x.id === rest.id), p = M.parseSong(rest.text);
    if (rest.title === p.meta.title) delete rest.title;
    if (rest.artist === p.meta.artist) delete rest.artist;
    if (orig && rest.text === orig.text) delete rest.text;
    delete rest.level; delete rest.tags; delete rest.kind;
  }
  rest.createdAt = rest.createdAt || Date.now();
  await songDb.put(rest);
}
