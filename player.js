// Backing-Track-Player mit Looper, Beat-Grid und Wellenform.
//
// Aufbau (Ordner player/):
//   loop-math.js, format.js   reine Rechnung und Texte, ohne Browser, mit Unit-Tests
//   state.js                  Zustand (nur Daten), track-data.js liest und speichert die Deck-Daten
//   engine.js                 Wiedergabe (Web Audio und Audio-Element), kennt kein DOM
//   loops.js, grid-actions.js, beat-detection.js   Bedienung und Takt-Erkennung
//   html.js                   HTML als reine Funktionen, compact-view.js und deck-view.js verbinden es mit dem DOM
// Diese Datei steckt die Teile zusammen und hält den Lebenszyklus: aufbauen, ans System anbinden, abbauen.
import { ac, audioMode } from './audio.js?v=81';
import { decodeTrack } from './decode.js?v=81';
import { makeGrid } from './grid.js?v=81';
import { resetOverview } from './waveform.js?v=81';
import { files as fileDb, settings } from './store.js?v=81';
import { $, $$, keepAwake, save, toast } from './ui.js?v=81';
import { createBeatDetection } from './player/beat-detection.js?v=81';
import { createCompactView } from './player/compact-view.js?v=81';
import { createDeckView } from './player/deck-view.js?v=81';
import { createEngine } from './player/engine.js?v=81';
import { createGridActions } from './player/grid-actions.js?v=81';
import { createLoopControls } from './player/loops.js?v=81';
import { createState, currentTrack } from './player/state.js?v=81';
import { createTrackData } from './player/track-data.js?v=81';

const noop = () => {};
// Wie viel dekodierter Ton (Bytes) höchstens im Speicher liegen darf, damit die Engine ihn benutzt
const MAX_BUFFER_BYTES = 210e6;

let active = null, stopSystem = null; // der laufende Player und sein Abbau
export let playerKey = null, playerSongId = null, playerPause = null, playerPending = null;

export function hidePlayer() {
  if (stopSystem) { stopSystem(); stopSystem = null; }
  playerKey = playerSongId = playerPause = null;
  if (active) { active.dispose(); active = null; }
  $$('.deck').forEach(d => d.remove()); document.body.classList.remove('deck-open');
  $('#player').hidden = true; $('#player').innerHTML = ''; document.body.classList.remove('has-player');
}
export function pausePlayer() { if (playerPause) playerPause(); }

export async function showPlayer(s) {
  // Der Player läuft beim Wechsel zwischen Songs und Tabs weiter. Neu aufgebaut wird nur für einen anderen Song mit Backing Track.
  const key = s.id + ':' + (s.tracks || []).join(',');
  if (!(s.tracks || []).length || key === playerKey || key === playerPending) return;
  playerPending = key;
  const tracks = [];
  try { for (const id of s.tracks || []) { const f = await fileDb.get(id); if (f) tracks.push(f); } } finally { if (playerPending === key) playerPending = null; }
  if (!tracks.length || key === playerKey) return;
  hidePlayer(); playerKey = key; playerSongId = s.id;
  const el = $('#player'); el.hidden = false; document.body.classList.add('has-player');

  const player = active = buildPlayer(s, tracks, el);
  stopSystem = connectSystem(player, s);
  playerPause = () => player.engine.pause();
  player.start();
}

/** Alle Teile erzeugen und miteinander verbinden. Jede Abhängigkeit wird ausdrücklich übergeben. */
function buildPlayer(song, tracks, el) {
  const state = createState(song, tracks);
  const data = createTrackData(state);
  const hooks = { notify: toast, playState: noop, sync: noop, rateChanged: noop, loopExited: noop, durationKnown: noop, audioStarted: () => keepAwake(true) };
  const engine = createEngine({ audio: new Audio(), state, webAudio: { ac, audioMode }, hooks });
  const quantOn = () => settings.get().quant !== false;
  const grid = makeGrid({ md: data.meta, cur: engine.cur, quantOn });

  let compact, deck; // die Ansichten brauchen die Steuerungen und umgekehrt: sie werden erst unten angelegt
  const changed = () => deck.render();
  const loops = createLoopControls({ state, engine, grid, data, notify: toast, changed });
  const gridActions = createGridActions({ state, engine, grid, data, notify: toast, changed });
  const detection = createBeatDetection({ state, grid, data, changed, progress: () => deck.progress(), notify: toast, saveSetting: save });
  const actions = { loadTrack, openDeck: () => deck.open(), closed: () => compact.draw() };
  compact = createCompactView({ el, state, engine, actions });
  deck = createDeckView({ state, engine, grid, data, loops, gridActions, detection, notify: toast, actions, quantOn });

  // Rückmeldungen der Wiedergabe an die Ansichten (nach dem Abbau nicht mehr: sonst träfe ein später Ereignis-Rest den nächsten Player)
  const live = fn => () => { if (!state.gone) fn(); };
  Object.assign(hooks, {
    playState: live(() => { compact.syncPlay(); deck.sync(); }),
    sync: live(() => deck.sync()),
    rateChanged: live(() => compact.syncRate()),
    loopExited: live(() => deck.render()),
    durationKnown: live(() => compact.syncDuration()),
  });

  /** Die gewählte Spur laden: Quelle einhängen, Loop zurücksetzen, dekodieren, Wellenform und Takt erkennen. */
  function loadTrack() {
    const track = currentTrack(state);
    engine.load(track.blob);
    state.A = state.B = null; state.loopOn = false; state.peaks = null; state.rounds = 0;
    compact.draw();
    const my = state.idx;
    decodeTrack(track.blob).then(async decoded => {
      if (state.gone || my !== state.idx) return;
      state.peaks = decoded.peaks; resetOverview(); deck.paint();
      if (decoded.buf && decoded.buf.length * decoded.buf.numberOfChannels * 4 <= MAX_BUFFER_BYTES) engine.setBuffer(decoded.buf); // ab jetzt Wiedergabe über die Engine
      await detection.autoDetect(decoded, my);
    }).catch(() => { state.beatMsg = 'Takt nicht erkannt'; deck.render(); });
  }

  let frame = 0;
  const tick = () => {
    if (state.gone) return;
    const t = engine.update();
    compact.update(t); deck.update(t);
    frame = requestAnimationFrame(tick);
  };
  return {
    engine,
    start() { loadTrack(); frame = requestAnimationFrame(tick); },
    dispose() { cancelAnimationFrame(frame); engine.dispose(); },
  };
}

/** An das System anbinden: Hintergrund und Sperrbildschirm. Gibt die Funktion zurück, die alles wieder abmeldet. */
function connectSystem({ engine }, song) {
  // In den Hintergrund: die Schleife über Web Audio wird dort von iOS angehalten, das Audio-Element läuft weiter
  const onVisibility = () => { if (document.hidden) engine.toBackground(); };
  document.addEventListener('visibilitychange', onVisibility);
  const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;
  const actions = ['play', 'pause', 'seekbackward', 'seekforward'];
  if (ms) {
    try { // Titel und Tasten auf dem Sperrbildschirm und im Kontrollzentrum
      ms.metadata = new MediaMetadata({ title: song.title || 'OpenFret', artist: song.artist || 'OpenFret' });
      ms.setActionHandler('play', () => engine.play()); ms.setActionHandler('pause', () => engine.pause());
      ms.setActionHandler('seekbackward', () => engine.seek(engine.cur() - 10)); ms.setActionHandler('seekforward', () => engine.seek(engine.cur() + 10));
    } catch { /* nicht überall unterstützt */ }
  }
  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    if (ms) { try { actions.forEach(k => ms.setActionHandler(k, null)); ms.metadata = null; } catch { /* nicht überall unterstützt */ } }
  };
}
