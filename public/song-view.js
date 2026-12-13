// Song: die Ansicht. Zustand und Regeln stehen in song/ (view-state, spelling, auto-scroll), HTML in song/html.js.
import { lookupChord, parseSong, songChords, isChord } from './music.js';
import { chordSvg } from './diagram.js';
import { chordDb, chordDbReady, getSong, saveSong } from './library.js';
import { showPlayer } from './player.js';
import { markOpened } from './songs-view.js';
import { $, keepAwake, main, nav, onLeave, S, save, setTop } from './ui.js';
import { createAutoScroll } from './song/auto-scroll.js';
import { openChordSheet } from './song/chord-sheet.js';
import { showDocument } from './song/document.js';
import { favoriteIcon, headerHtml, songBodyHtml, toolsHtml } from './song/html.js';
import { openSongMenu } from './song/menu.js';
import { createSpelling, songKeyRoot, usesGermanH } from './song/spelling.js';
import { applyAction, createViewState, prefsOf } from './song/view-state.js';

const isTextSong = s => s.kind === 'chordpro' || !s.kind;

export async function viewSong(id) {
  const song = await getSong(id);
  if (!song) { main.innerHTML = '<p class="empty">Song nicht gefunden.</p>'; return; }
  await chordDbReady; markOpened(id);
  const text = isTextSong(song), parsed = text ? parseSong(song.text || '') : null;
  let st = createViewState(song, S, parsed?.meta.capo);
  let liveView = null; // das offene ChordPro-Dokument, auf das das ⋯-Menü zugreift
  const persistPrefs = () => saveSong({ ...song, ...prefsOf(st) });

  setTop(headerHtml(song, text), true);
  $('#bk').onclick = () => history.length > 1 ? history.back() : nav('#/songs');
  if ($('#ed')) $('#ed').onclick = () => nav('#/edit/' + encodeURIComponent(song.id));
  $('#fav').onclick = async () => { song.fav = !song.fav; await persistPrefs(); $('#fav').innerHTML = favoriteIcon(song.fav); };
  $('#mn').onclick = () => openSongMenu(song, liveView);

  if (song.kind === 'pdf' || song.kind === 'image') { await showDocument(song); await showPlayer(song); return; }
  if (!text) { main.innerHTML = '<p class="empty">Diese Art von Song kann ich nicht anzeigen.</p>'; return; }

  main.innerHTML = `<div class="tools" id="tools"></div><div class="song" id="song"></div>`;
  const songEl = $('#song'), chords = songChords(parsed);
  const spell = createSpelling({ keyRoot: songKeyRoot(parsed.meta, chords), german: S.german, germanIn: usesGermanH(song.text) });
  const picture = token => {
    const hit = lookupChord(chordDb, st.inst, spell.lookupToken(token, st));
    return hit ? chordSvg(hit.positions[0], chordDb[st.inst].strings, { lefty: S.lefty, size: 0.62, showFingers: false }) : null;
  };

  const scroller = createAutoScroll({
    speed: () => st.speed, scrollBy: px => window.scrollBy(0, px), atBottom: () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2,
    requestFrame: requestAnimationFrame, cancelFrame: cancelAnimationFrame, keepAwake, onChange: () => drawTools(),
  });
  const drawTools = () => { $('#tools').innerHTML = toolsHtml(st, scroller.isOn()); };
  const drawSong = () => {
    songEl.style.setProperty('--fs', st.font + 'px');
    songEl.classList.toggle('nochords', !st.chords);
    songEl.innerHTML = songBodyHtml({ parsed, chords, st, spell, picture });
  };
  const act = action => {
    const next = applyAction(st, action); st = next.st;
    if (next.fontChanged) save({ fontSize: st.font });
    drawTools(); drawSong(); persistPrefs();
  };
  drawTools(); drawSong();

  $('#tools').onclick = e => {
    const action = e.target.closest('[data-a]')?.dataset.a;
    if (action === 's') scroller.toggle(); else if (action) act(action);
  };
  songEl.addEventListener('touchstart', () => scroller.stop(), { passive: true });
  songEl.onclick = e => {
    const token = e.target.closest('[data-c]')?.dataset.c;
    if (!token || !isChord(token.replace(/\*$/, ''))) return;
    openChordSheet({ hit: lookupChord(chordDb, st.inst, spell.lookupToken(token, st)), label: spell.show(token, st), inst: st.inst, db: chordDb[st.inst], lefty: S.lefty });
  };
  liveView = { state: () => st, act };
  onLeave(() => { scroller.dispose(); keepAwake(false); liveView = null; });
  await showPlayer(song);
}
