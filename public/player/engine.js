// Wiedergabe des Backing-Tracks. Kennt weder DOM noch Ansicht: Änderungen meldet sie über hooks.
// Zwei Wege, je nach Lage:
//  - Engine: der ganze Track liegt dekodiert im Speicher und läuft über Web Audio. Springen, Loop setzen, ändern und verlassen
//    geschehen sofort und samplegenau (Loop-Grenzen der laufenden Quelle werden direkt umgestellt, ein Sprung startet eine neue Quelle).
//  - Audio-Element: bei Tempo ungleich 100 % (Tonhöhe bleibt erhalten), bei Pause zwischen den Runden und solange der Puffer noch lädt.
import { clamp } from '../bundle/core.js';
import { canLoop as loopable, enginePosition, trainingRate } from '../bundle/core.js';

/**
 * @typedef {Object} EngineHooks  Rückmeldungen an die Ansicht (alle Pflicht, dürfen leer sein)
 * @property {(msg:string)=>void} notify  kurze Meldung an die Person
 * @property {()=>void} playState   Abspielen oder Pause hat sich geändert
 * @property {()=>void} sync        Anzeige von Tempo, Loop-Info oder Runde aktualisieren
 * @property {()=>void} rateChanged Tempo wurde gesetzt
 * @property {()=>void} loopExited  Ein Sprung hat den Loop verlassen
 * @property {()=>void} durationKnown Die Länge der Spur ist jetzt bekannt
 * @property {()=>void} audioStarted  Das Audio-Element hat zu spielen begonnen
 */

/**
 * @param {{audio: HTMLAudioElement, state: import('../../src/features/player/state').PlayerState, webAudio: {ac:()=>AudioContext, audioMode:(m:string)=>void}, hooks: EngineHooks}} o
 */
export function createEngine({ audio, state, webAudio, hooks }) {
  const { ac, audioMode } = webAudio;
  let eng = null;          // laufende Web-Audio-Quelle: { src, t0, p0, A, B, loop }
  let buffer = null;       // dekodierter Track für die Engine
  let idlePos = 0;         // Position, solange nichts läuft
  let lastPos = 0;         // letzte Position der Engine (erkennt den Rücksprung im Loop)
  let gapTimer = null;     // Timer der Pause zwischen den Runden
  let playRetry = 0, recovered = false;
  let blob = null, objectUrl = null;

  audio.preload = 'auto';
  if ('preservesPitch' in audio) audio.preservesPitch = true; else if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;

  const canLoop = () => loopable(state.A, state.B);
  const dur = () => isFinite(audio.duration) ? audio.duration : 0;
  const useEngine = () => !!buffer && state.rate === 1 && state.gap === 0 && !state.gone;
  const applyRate = () => { audio.defaultPlaybackRate = state.rate; audio.playbackRate = state.rate; }; // iOS setzt das Tempo beim Laden und nach Pausen gern zurück

  // audio.play() kann abgelehnt werden (iOS verlangt eine Berührung, schnelles Pausieren, Laden). Ablehnungen werden behandelt statt zu verpuffen.
  const playElement = () => {
    const pr = audio.play(); if (!pr || !pr.catch) return;
    pr.catch(e => {
      if (state.gone || !e) return;
      if (e.name === 'NotAllowedError') hooks.notify('Zum Starten bitte Play antippen');
      else if (e.name !== 'AbortError' && playRetry++ < 2) setTimeout(() => { if (!state.gone && audio.paused && !eng) playElement(); }, 250);
    });
  };

  // ---------- Position ----------
  const enginePos = () => {
    if (!eng) return idlePos;
    return enginePosition({ p0: eng.p0, elapsed: ac().currentTime - eng.t0, loop: eng.loop ? { a: eng.A, b: eng.B } : null, dur: dur() });
  };
  const cur = () => eng ? enginePos() : audio.paused ? idlePos : audio.currentTime;
  const playing = () => !!eng || !audio.paused;

  // ---------- Engine (Web Audio) ----------
  const kill = () => { if (!eng) return; try { eng.src.onended = null; eng.src.stop(); eng.src.disconnect(); } catch { /* war schon beendet */ } eng = null; };
  const start = pos => {
    const c = ac(); kill(); audioMode('playback'); // hörbar auch bei stummem Klingelschalter
    const looping = state.loopOn && canLoop();
    const p = clamp(looping && pos >= state.B ? state.A : pos, 0, Math.max(0, dur() - 0.02));
    const src = c.createBufferSource(), when = c.currentTime + 0.003;
    src.buffer = buffer; if (looping) { src.loop = true; src.loopStart = state.A; src.loopEnd = state.B; }
    src.connect(c.destination); src.start(when, p);
    eng = { src, t0: when, p0: p, A: state.A, B: state.B, loop: looping }; lastPos = p;
    src.onended = () => { if (eng && eng.src === src) { idlePos = dur(); eng = null; hooks.playState(); } };
    c.onstatechange = () => { if (eng && c.state !== 'running') { c.resume().catch(() => {}); setTimeout(() => { if (eng && ac().state !== 'running') toElement(true); }, 800); } };
    hooks.playState();
  };
  // Loop an der laufenden Quelle ändern, ohne sie neu zu starten
  const retuneLoop = () => {
    const p = enginePos(), looping = state.loopOn && canLoop();
    if (looping && (p >= state.B || p < state.A - 0.5)) { start(state.A); return; } // außerhalb des Loops: an den Anfang springen
    eng.p0 = p; eng.t0 = ac().currentTime; eng.A = state.A; eng.B = state.B; eng.loop = looping; eng.src.loop = looping;
    if (looping) { eng.src.loopStart = state.A; eng.src.loopEnd = state.B; }
    lastPos = p;
  };
  // Zwischen Engine und Audio-Element wechseln (Tempo, Hintergrund, Puffer noch nicht fertig)
  const toElement = resume => { const p = enginePos(); kill(); idlePos = p; audio.currentTime = p; if (resume) playElement(); hooks.playState(); };
  const toEngine = () => { const p = audio.currentTime; audio.pause(); idlePos = p; start(p); };

  // ---------- Steuerung ----------
  const cancelGap = () => { if (gapTimer) { clearTimeout(gapTimer); gapTimer = null; } };
  const park = t => { idlePos = t; audio.currentTime = t; }; // Position setzen, ohne zu spielen (Audio-Element)
  /** Zu t springen, ohne den Loop zu verlassen. */
  const jump = t => { if (eng) start(t); else park(t); };
  /** Zu t springen. Liegt t außerhalb des Loops, wird der Loop verlassen. */
  const seek = t => {
    t = clamp(t, 0, dur());
    if (state.loopOn && canLoop() && (t < state.A - 0.001 || t >= state.B)) { state.loopOn = false; if (eng) retuneLoop(); hooks.loopExited(); }
    if (eng) { start(t); return; }
    park(t);
  };
  const play = () => {
    ac(); cancelGap();
    let p = cur(); if (state.loopOn && canLoop() && (p < state.A - 0.05 || p >= state.B)) p = state.A;
    if (useEngine()) { start(p); return; }
    audio.currentTime = p; playElement();
  };
  const pause = () => { cancelGap(); if (eng) { idlePos = enginePos(); kill(); } else { idlePos = audio.currentTime; audio.pause(); } hooks.playState(); };
  const toggle = () => playing() ? pause() : play();
  /**
   * Nach einer Loop-Änderung (neu gesetzt, ein- oder ausgeschaltet, verändert) die Wiedergabe anpassen.
   * Läuft die Engine, werden die Grenzen der Quelle umgestellt. Sonst springt das Audio-Element nach IN, wenn shouldPark(position) gilt.
   */
  const loopChanged = shouldPark => {
    if (eng) retuneLoop();
    else if (shouldPark && shouldPark(cur())) park(state.A);
  };
  const setRate = r => {
    state.rate = clamp(Math.round(r * 100) / 100, 0.25, 2); audio.playbackRate = state.rate;
    if (eng && state.rate !== 1) toElement(true); else if (!audio.paused && state.rate === 1 && useEngine()) toEngine();
    hooks.sync(); hooks.rateChanged();
  };
  // Eine Runde ist zu Ende (nur Audio-Element: Tempo ungleich 100 % oder Pause zwischen den Runden)
  const wrap = () => {
    state.rounds++;
    const faster = trainingRate(state.rate, state.rounds, state.train); if (faster != null) setRate(faster);
    if (state.gap > 0) { audio.pause(); park(state.A); gapTimer = setTimeout(() => { gapTimer = null; if (!state.gone) playElement(); }, state.gap * 1000); }
    else audio.currentTime = state.A;
    hooks.sync();
  };

  // ---------- Quelle laden ----------
  /** Neue Spur: Quelle einhängen. Der dekodierte Puffer folgt später (setBuffer). */
  const load = newBlob => {
    kill(); buffer = null; idlePos = 0; blob = newBlob;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob); audio.src = objectUrl; applyRate();
  };
  /** Puffer bereit: ab jetzt läuft die Wiedergabe über die Engine (mitten im Spielen nahtlos). */
  const setBuffer = buf => { buffer = buf; if (!audio.paused && state.rate === 1 && state.gap === 0) toEngine(); };

  /** Einmal pro Bild aufrufen: zählt Runden mit, führt das Audio-Element am Loop-Ende zurück und liefert die Position. */
  const update = () => {
    const t = cur();
    if (eng && eng.loop) { if (t < lastPos - (eng.B - eng.A) / 2) { state.rounds++; hooks.sync(); } lastPos = t; }
    if (!eng && state.loopOn && canLoop() && !audio.paused && !gapTimer && t >= state.B - 0.015) wrap();
    return t;
  };
  /** Die Seite geht in den Hintergrund: iOS hält Web Audio dort an, das Audio-Element läuft weiter. */
  const toBackground = () => { if (eng) toElement(true); };

  // ---------- Ereignisse des Audio-Elements ----------
  audio.addEventListener('loadedmetadata', () => { applyRate(); hooks.durationKnown(); });
  audio.addEventListener('canplay', applyRate);
  audio.addEventListener('playing', () => { recovered = false; playRetry = 0; applyRate(); });
  audio.addEventListener('error', () => { // Datei neu anbinden, einmal pro Störung
    if (state.gone || recovered) return; recovered = true; const t = audio.currentTime || 0;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob); audio.src = objectUrl; audio.currentTime = t; hooks.notify('Wiedergabe neu verbunden');
  });
  audio.addEventListener('play', () => { applyRate(); hooks.playState(); hooks.audioStarted(); });
  audio.addEventListener('pause', () => hooks.playState());
  audio.addEventListener('ended', () => { if (state.loopOn && canLoop()) { wrap(); if (!gapTimer) playElement(); } });

  /** Alles anhalten und freigeben. */
  const dispose = () => {
    state.gone = true; cancelGap(); kill(); buffer = null;
    audio.pause();
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
  };

  return { load, setBuffer, cur, dur, playing, play, pause, toggle, seek, jump, loopChanged, setRate, update, toBackground, dispose };
}
