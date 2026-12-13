// Backing-Track-Player: Zustand. createPlayer legt das gemeinsame Objekt P an, das alle Teile des Players benutzen
// (Wiedergabe, Loops, Takterkennung, Ansicht). Reine Hilfen stehen als eigene Funktionen darunter.
import { persist, settings } from './store.js';
import { getSong, saveSong } from './library.js';
import { toast } from './ui.js';

export const ft = t => { t = Math.max(0, t || 0); return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; }; // 1:05.3

export function createPlayer(song, tracks, el) {
  const P = { song, tracks, el };
  P.idx = 0;
  P.A = null;
  P.B = null;
  P.rate = 1;
  P.loopOn = false;
  P.gap = 0;
  P.train = false;
  P.rounds = 0;
  P.peaks = null;
  P.inGap = null;
  P.gone = false;
  P.raf = 0;
  P.zoom = 8;
  P.deck = null;
  P.gridOpen = false;
  P.gridDrag = false;
  P.nnBusy = null;
  P.nnHave = {};
  P.loops = [...(P.song.loops || [])];
  P.meta = JSON.parse(JSON.stringify(P.song.deck || {}));
  P.audio = new Audio();
  P.audio.preload = 'auto';
  if ('preservesPitch' in P.audio) P.audio.preservesPitch = true; else if ('webkitPreservesPitch' in P.audio) P.audio.webkitPreservesPitch = true;
  // a.play() kann abgelehnt werden (iOS verlangt eine Berührung, schnelles Pausieren, Laden). Ablehnungen werden behandelt statt zu verpuffen.
  P.playRetry = 0;
  P.playEl = () => {
    const pr = P.audio.play(); if (!pr || !pr.catch) return;
    pr.catch(e => {
      if (P.gone || !e) return;
      if (e.name === 'NotAllowedError') toast('Zum Starten bitte Play antippen');
      else if (e.name !== 'AbortError' && P.playRetry++ < 2) setTimeout(() => { if (!P.gone && P.audio.paused && !P.eng) P.playEl(); }, 250);
    });
  };
  P.applyRate = () => { P.audio.defaultPlaybackRate = P.rate; P.audio.playbackRate = P.rate; };
  P.dur = () => isFinite(P.audio.duration) ? P.audio.duration : 0;
  P.md = () => P.meta[P.tracks[P.idx].id] || (P.meta[P.tracks[P.idx].id] = { bpm: 0, off: 0, cues: [null, null, null, null] });
  P.myLoops = () => P.loops.filter(l => l.file === P.tracks[P.idx].id);
  P.saveDeck = async () => { const cur = await getSong(P.song.id); if (!cur) return; cur.loops = P.loops; cur.deck = P.meta; await saveSong(cur); persist(); };
  P.canLoop = () => P.A != null && P.B != null && P.B - P.A > .1;
  P.quantOn = () => settings.get().quant !== false;
  // Der ganze Track liegt dekodiert im Speicher und wird über Web Audio abgespielt.
  // Springen, Loop setzen, Loop ändern und Loop verlassen geschehen sofort und samplegenau, ohne zu suchen und ohne Warten:
  //  - Loop setzen oder ändern: loopStart und loopEnd der laufenden Quelle werden direkt umgestellt
  //  - Springen oder Start am Loop-Anfang: eine neue Quelle beginnt in 3 Millisekunden am Zielpunkt
  // Das Audio-Element bleibt nur für Tempo ungleich 100 % (Tonhöhe bleibt erhalten) und solange der Puffer noch lädt.
  P.decP = null;
  P.fullBuf = null;
  P.eng = null;
  P.idlePos = 0;
  P.lastPos = 0;
  P.beatMsg = "";
  P.lastPaint = 0;
  return P;
}
