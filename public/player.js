// Backing-Track-Player mit Looper, Beat-Grid und Wellenform.
// Aufbau: player-state (gemeinsamer Zustand P), player-transport (Wiedergabe), player-loops, player-beats, player-view.
// Diese Datei hält den Lebenszyklus: Player aufbauen, ans System anbinden (Sperrbildschirm, Hintergrund), wieder abbauen.
import { createPlayer } from './player-state.js';
import { setupTransport } from './player-transport.js';
import { setupLoops } from './player-loops.js';
import { setupBeats } from './player-beats.js';
import { setupView } from './player-view.js';
import { files as fileDb } from './store.js';
import { $, $$, fmtTime, keepAwake, toast } from './ui.js';

// ---------- Backing-Track-Player mit Looper ----------
let active = null, playerStop = null; // der laufende Player (P) und sein Abbau
export let playerKey = null, playerSongId = null, playerPause = null, playerPending = null;
export function hidePlayer() {
  if (playerStop) { playerStop(); playerStop = null; }
  playerKey = playerSongId = playerPause = null;
  if (active) {
    active.audio.pause();
    if (active.url) URL.revokeObjectURL(active.url);
    active = null;
  }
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

  const P = active = createPlayer(s, tracks, el);
  setupTransport(P); setupLoops(P); setupBeats(P); setupView(P);
  listenToAudio(P);
  const stopMediaSession = connectMediaSession(P);
  // In den Hintergrund: die Schleife über Web Audio wird dort von iOS angehalten, das Audio-Element läuft weiter
  P.onVis = () => { if (document.hidden && P.eng) P.toElement(true); };
  document.addEventListener('visibilitychange', P.onVis);
  playerStop = () => {
    P.gone = true; cancelAnimationFrame(P.raf); P.cancelGap(); document.removeEventListener('visibilitychange', P.onVis);
    P.engKill(); P.fullBuf = null;
    stopMediaSession();
  };
  playerPause = () => P.pause();
  P.load();
  P.raf = requestAnimationFrame(P.tick);
}

// Ereignisse des Audio-Elements: Tempo halten, bei Störung neu verbinden, Symbole und Display-Sperre nachführen
function listenToAudio(P) {
  const a = P.audio;
  let recovered = false;
  a.addEventListener('loadedmetadata', () => { P.applyRate(); const sk = $('#sk'); if (sk) sk.max = P.dur(); $('#dur') && ($('#dur').textContent = fmtTime(P.dur())); });
  a.addEventListener('canplay', P.applyRate);
  a.addEventListener('playing', () => { recovered = false; P.playRetry = 0; P.applyRate(); });
  a.addEventListener('error', () => { // Datei neu anbinden, einmal pro Störung
    if (P.gone || recovered) return; recovered = true; const t = a.currentTime || 0;
    if (P.url) URL.revokeObjectURL(P.url); P.url = URL.createObjectURL(P.tracks[P.idx].blob); a.src = P.url; a.currentTime = t; toast('Wiedergabe neu verbunden');
  });
  a.addEventListener('play', () => { P.applyRate(); P.updateIcons(); keepAwake(true); });
  a.addEventListener('pause', () => P.updateIcons());
  a.addEventListener('ended', () => { if (P.loopOn && P.canLoop()) { P.wrap(); if (!P.inGap) P.playEl(); } });
}

// Sperrbildschirm und Kontrollzentrum: Titel und Tasten. Gibt die Funktion zurück, die alles wieder abmeldet.
function connectMediaSession(P) {
  const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;
  if (!ms) return () => {};
  try {
    ms.metadata = new MediaMetadata({ title: P.song.title || 'OpenFret', artist: P.song.artist || 'OpenFret' });
    ms.setActionHandler('play', () => P.play()); ms.setActionHandler('pause', () => P.pause());
    ms.setActionHandler('seekbackward', () => P.seek(P.cur() - 10)); ms.setActionHandler('seekforward', () => P.seek(P.cur() + 10));
  } catch {}
  return () => { try { ['play', 'pause', 'seekbackward', 'seekforward'].forEach(k => ms.setActionHandler(k, null)); ms.metadata = null; } catch {} };
}
