// Rechnung rund um Loops, Position und Tap-Tempo. Reine Funktionen: keine Browser-Objekte, kein Zustand, daher einzeln testbar.
// Zeiten sind Sekunden. Ein Loop läuft von a (IN) bis b (OUT). null bedeutet: nicht gesetzt.
import { clamp } from '../util.js?v=81';

/** Kürzester erlaubter Loop in Sekunden. */
export const MIN_LOOP = 0.1;

/** Ein Loop zählt erst, wenn IN und OUT gesetzt sind und mehr als MIN_LOOP auseinanderliegen. */
export const canLoop = (a, b) => a != null && b != null && b - a > MIN_LOOP;

/**
 * Abspielposition einer laufenden Quelle: Startposition p0 plus verstrichene Zeit.
 * Läuft sie in einem Loop, wird die Position in den Loop gefaltet. Nie hinter dem Ende (dur).
 * @param {{p0:number, elapsed:number, loop:({a:number,b:number}|null), dur:number}} o
 */
export function enginePosition({ p0, elapsed, loop, dur }) {
  let p = p0 + Math.max(0, elapsed);
  if (loop && p >= loop.b) p = loop.a + ((p - loop.a) % (loop.b - loop.a));
  return Math.min(p, dur);
}

/**
 * Trainingsmodus: nach jeder zweiten Runde wird das Tempo um 5 % erhöht, bis 100 %.
 * @returns {number|null} das neue Tempo, oder null, wenn es gleich bleibt
 */
export function trainingRate(rate, rounds, train) {
  return train && rate < 1 && rounds % 2 === 0 ? Math.min(1, rate + 0.05) : null;
}

/**
 * IN setzen. t ist die (schon eingerastete) Zeit. Liegt OUT nicht mehr hinter IN, wird OUT gelöscht und der Loop beendet.
 * @returns {{a:number, b:(number|null), loopOn:boolean}}
 */
export function setLoopIn({ t, b, loopOn }) {
  const drop = b != null && b <= t + MIN_LOOP;
  return { a: t, b: drop ? null : b, loopOn: drop ? false : loopOn };
}

/**
 * OUT setzen. quantize rastet am Grid ein. Ist der Loop dadurch zu kurz, wird er am Grid auf einen Beat verlängert.
 * @param {{a:(number|null), t:number, quantize:(t:number)=>number, grid:Grid}} o
 * @returns {{b:number}|{error:string}}
 */
export function computeLoopOut({ a, t, quantize, grid }) {
  if (a == null) return { error: 'Erst IN setzen' };
  if (t <= a + MIN_LOOP) return { error: 'OUT muss nach IN liegen' };
  let b = quantize(t);
  if (b <= a + MIN_LOOP && grid.has) b = grid.beatsFrom(a, 1);
  return { b };
}

/**
 * Auto-Loop: Start auf dem nächsten Beat, Ende n Beats später (ohne Grid: n Sekunden). Folgt dem Grid auch bei Tempowechseln.
 * @returns {{a:number, b:number}}
 */
export function autoLoopRange({ t, n, dur, grid }) {
  const start = grid.has ? grid.snap(t) : t;
  const end = grid.has ? grid.beatsFrom(start, n) : start + n;
  return { a: clamp(start, 0, Math.max(0, dur - 0.2)), b: Math.min(dur, end) };
}

/** Neues OUT, wenn der Loop um factor gestreckt wird (0,5 = halbieren, 2 = verdoppeln). */
export function resizedLoopEnd({ a, b, factor, dur, grid }) {
  const nb = grid.has ? grid.beatsFrom(a, grid.beatsBetween(a, b) * factor) : a + (b - a) * factor;
  return clamp(nb, a + MIN_LOOP, dur);
}

/**
 * Welche Loop-Marke liegt am Finger? Näher als radius Pixel zählt; sind beide nah, gewinnt die näheren.
 * @returns {'A'|'B'|null}
 */
export function pickMarker({ t, a, b, pxPerSec, radius = 18 }) {
  const near = x => x != null && Math.abs(x - t) * pxPerSec < radius;
  if (near(a) && (!near(b) || Math.abs(a - t) <= Math.abs(b - t))) return 'A';
  return near(b) ? 'B' : null;
}

/**
 * Eine Loop-Marke verschieben. t ist die (schon eingerastete) Zeit. IN bleibt vor OUT und umgekehrt.
 * @returns {{a:(number|null), b:(number|null)}}
 */
export function dragMarker({ kind, t, a, b, dur }) {
  if (kind === 'A') return { a: clamp(Math.min(t, b != null ? b - MIN_LOOP : 1e9), 0, dur), b };
  return { a, b: clamp(Math.max(t, a + MIN_LOOP), 0, dur) };
}

/**
 * Tap-Tempo: aus den Zeitpunkten der Taps (ms) das Tempo in BPM. Eine Pause von mehr als maxGap ms beginnt neu.
 * @returns {{taps:number[], bpm:(number|null)}} bpm ist null, solange nur ein Tap vorliegt
 */
export function tapTempo({ taps, now, maxGap = 2000 }) {
  const kept = taps.length && now - taps[taps.length - 1] > maxGap ? [] : taps;
  const next = [...kept, now];
  if (next.length < 2) return { taps: next, bpm: null };
  const interval = (next[next.length - 1] - next[0]) / (next.length - 1);
  return { taps: next, bpm: Math.round(60000 / interval * 10) / 10 };
}
