// Song-Ansicht: das Menü ⋯ mit Anzeige-Einstellungen und Aktionen für den Song.
import { AUDIO_EXT } from '../import.js';
import { getSong, saveSong } from '../library.js';
import { hidePlayer, playerSongId } from '../player.js';
import { removeSong } from '../songs-view.js';
import { files as fileDb, persist, songs as songDb, uid } from '../store.js';
import { $, $$, download, nav, own, pick, route, sheet } from '../ui.js';
import { menuHtml } from './html.js';

/** Nach einer Änderung am Song: Menü schließen, sichern und die Ansicht neu aufbauen */
const refresh = close => { close(); persist(); route(); };
/** Zeichen, die in Dateinamen nicht erlaubt sind */
const FORBIDDEN_IN_FILENAME = /[\\/:*?"<>|]/g;

async function addTracks(song, close) {
  const files = await pick({ accept: AUDIO_EXT.map(e => '.' + e).join(',') + ',audio/*', multiple: true });
  if (!files.length) return;
  const ids = [];
  for (const f of files) {
    const id = uid();
    await fileDb.put({ id, name: f.name, type: f.type || 'audio/mpeg', size: f.size, blob: await own(f, f.type || 'audio/mpeg') });
    ids.push(id);
  }
  const current = await getSong(song.id);
  current.tracks = [...(current.tracks || []), ...ids];
  await saveSong(current); refresh(close);
}
async function swapTitleAndArtist(song, close) {
  const current = await getSong(song.id);
  [current.title, current.artist] = [current.artist || '', current.title || ''];
  await saveSong(current); refresh(close);
}
function exportChordPro(song, close) {
  download(new Blob([song.text], { type: 'text/plain' }), (song.title || 'song').replace(FORBIDDEN_IN_FILENAME, '_') + '.cho');
  close();
}
function printSong(song, close) { close(); setTimeout(() => window.print(), 100); }
async function resetToOriginal(song, close) {
  if (playerSongId === song.id) hidePlayer();
  const original = await songDb.get(song.id);
  for (const t of original?.tracks || []) await fileDb.del(t);
  await songDb.del(song.id); close(); route();
}
async function deleteSong(song, close) { await removeSong(song); close(); nav('#/songs'); }

const ACTIONS = { '#m-tr': addTracks, '#m-sw': swapTitleAndArtist, '#m-ex': exportChordPro, '#m-pr': printSong, '#m-rs': resetToOriginal, '#m-del': deleteSong };

/** Die Einstellungen im Menü (Schrift, Instrument, Akkorde) bedienen den offenen Song und zeigen danach den neuen Stand */
function bindViewControls(el, view) {
  $$('[data-sa]', el).forEach(b => b.onclick = () => {
    view.act(b.dataset.sa);
    const v = view.state();
    $('#m-fs', el).textContent = v.font;
    $$('#m-in button', el).forEach(x => x.classList.toggle('on', (x.dataset.sa === 'ig') === (v.inst === 'guitar')));
    $('#m-hc', el).classList.toggle('on', v.chords); $('#m-hc', el).setAttribute('aria-checked', v.chords);
  });
}

/**
 * @param {object} song
 * @param {{ state: () => import('./view-state.js').ViewState, act: (action: string) => void } | null} view  der offene ChordPro-Song, sonst null
 */
export function openSongMenu(song, view) {
  const now = view && view.state();
  sheet(menuHtml(song, now && { fs: now.font, inst: now.inst, chords: now.chords }), (el, close) => {
    if (view) bindViewControls(el, view);
    for (const [selector, action] of Object.entries(ACTIONS)) { const item = $(selector, el); if (item) item.onclick = () => action(song, close); }
  });
}
