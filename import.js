// Import: Text, ChordPro, PDF, Bilder, Audio und ZIP (auch ganze Ordner)
import * as M from './music.js?v=77';
import { files as fileDb, persist, songs as songDb, uid } from './store.js?v=77';
import { own } from './ui.js?v=77';

// ---------- Import ----------
export const TEXT_EXT = ['txt', 'cho', 'chopro', 'chordpro', 'crd', 'pro', 'tab', 'chord', 'md'];
export const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac', 'webm'];
export const IMG_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'];
const extOf = n => (n.split('.').pop() || '').toLowerCase();
const baseOf = n => n.replace(/\.[^.]+$/, '');
// "Song - Backing Track", "Song (backing)", "Song_bt" → "Song"
const groupKey = n => baseOf(n).toLowerCase().replace(/[\s_-]*[\(\[]?(backing[\s_-]*track|backing|playalong|play-along|bt|jam[\s_-]*track|instrumental|karaoke|minus[\s_-]*one)[\)\]]?$/i, '').replace(/[\s_]+/g, ' ').trim();
function titleFromName(n) {
  let b = baseOf(n).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  b = b.replace(/[\s-]*[\(\[]?(backing\s*track|backing|playalong|bt|jam\s*track|instrumental)[\)\]]?$/i, '').trim();
  const m = /^(.+?)\s+-\s+(.+)$/.exec(b);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: '', title: b };
}
function guessInstrument(text, path) {
  if (/ukulele|\buke\b/i.test(path || '')) return 'ukulele';
  if (/ukulele|\buke\b/i.test(text.slice(0, 400))) return 'ukulele';
  const tabs = text.split('\n').filter(M.isTabLine);
  if (tabs.length >= 4) { const starts = tabs.slice(0, 8).map(l => l.trim()[0]?.toUpperCase()); if (starts.includes('A') && starts.includes('G') && !starts.includes('B') && !starts.includes('D')) return 'ukulele'; }
  return '';
}

// ZIP-Dateien entpacken (Deflate über DecompressionStream, kein Zusatzpaket nötig)
async function unzip(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), out = [];
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Keine gültige ZIP-Datei');
  let n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true);
  const dec = new TextDecoder('utf-8');
  for (; n > 0; n--) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const path = dec.decode(buf.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (path.endsWith('/') || path.startsWith('__MACOSX/') || path.split('/').pop().startsWith('.')) continue;
    const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = buf.subarray(start, start + csize);
    let data;
    if (method === 0) data = raw;
    else if (method === 8) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else continue;
    const name = path.split('/').pop(), f = new File([data], name, { type: AUDIO_EXT.includes(extOf(name)) ? 'audio/' + (extOf(name) === 'mp3' ? 'mpeg' : extOf(name)) : extOf(name) === 'pdf' ? 'application/pdf' : '' });
    out.push(f);
  }
  return out;
}
async function expandZips(list) {
  const out = [];
  for (const f of list) out.push(...(extOf(f.name) === 'zip' ? await unzip(f) : [f]));
  return out;
}

export async function importFiles(list) {
  list = await expandZips(list);
  const groups = new Map(), skipped = [];
  for (const f of list) {
    const e = extOf(f.name);
    if (f.name.startsWith('.')) continue;
    const kind = TEXT_EXT.includes(e) ? 'text' : e === 'pdf' ? 'pdf' : IMG_EXT.includes(e) ? 'image' : AUDIO_EXT.includes(e) || f.type.startsWith('audio/') ? 'audio' : null;
    if (!kind) { skipped.push(f.name); continue; }
    const k = groupKey(f.name);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ f, kind, path: f.webkitRelativePath || f.name });
  }
  let nSongs = 0, nTracks = 0;
  for (const items of groups.values()) {
    const docs = items.filter(i => i.kind !== 'audio'), tracks = items.filter(i => i.kind === 'audio');
    const trackIds = [];
    for (const t of tracks) { const id = uid(); await fileDb.put({ id, name: t.f.name, type: t.f.type || 'audio/mpeg', size: t.f.size, blob: await own(t.f, t.f.type || 'audio/mpeg') }); trackIds.push(id); nTracks++; }
    const mk = async d => {
      const nm = titleFromName(d.f.name), song = { id: uid(), createdAt: Date.now(), tracks: [], fav: false, source: d.path };
      if (d.kind === 'text') {
        const text = await d.f.text(); const p = M.parseSong(text);
        Object.assign(song, { kind: 'chordpro', text, title: p.meta.title || nm.title, artist: p.meta.artist || nm.artist, instrument: guessInstrument(text, d.path) });
      } else {
        const id = uid(); await fileDb.put({ id, name: d.f.name, type: d.f.type || (d.kind === 'pdf' ? 'application/pdf' : 'image/*'), size: d.f.size, blob: await own(d.f, d.f.type || (d.kind === 'pdf' ? 'application/pdf' : '')) });
        Object.assign(song, { kind: d.kind, fileId: id, title: nm.title, artist: nm.artist, instrument: guessInstrument('', d.path) });
      }
      return song;
    };
    if (docs.length) {
      for (let i = 0; i < docs.length; i++) { const s = await mk(docs[i]); if (i === 0) s.tracks = trackIds; await songDb.put(s); nSongs++; }
    } else if (tracks.length) {
      const nm = titleFromName(tracks[0].f.name);
      await songDb.put({ id: uid(), kind: 'chordpro', text: '', title: nm.title, artist: nm.artist, tracks: trackIds, createdAt: Date.now(), source: tracks[0].path, instrument: guessInstrument('', tracks[0].path) });
      nSongs++;
    }
  }
  persist();
  return { nSongs, nTracks, skipped };
}
