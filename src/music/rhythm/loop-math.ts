/**
 * Rechnung rund um Loops, Position und Tap-Tempo. Reine Funktionen ohne Browser und Zustand.
 * Zeiten sind Sekunden. Ein Loop läuft von a (IN) bis b (OUT). null bedeutet: nicht gesetzt.
 */
import { clamp } from "../../core/format";

/** Kürzester erlaubter Loop in Sekunden. */
export const MIN_LOOP = 0.1;

/** Der Teil des Beat-Grids, den die Loop-Rechnung braucht. */
export type LoopGrid =
  | { readonly has: false }
  | {
      readonly has: true;
      snap(t: number): number;
      beatsFrom(t: number, beats: number): number;
      beatsBetween(a: number, b: number): number;
    };

/** Ein Loop zählt erst, wenn IN und OUT gesetzt sind und mehr als MIN_LOOP auseinanderliegen. */
export const canLoop = (a: number | null, b: number | null): boolean =>
  a != null && b != null && b - a > MIN_LOOP;

/**
 * Abspielposition einer laufenden Quelle: Startposition plus verstrichene Zeit.
 * Läuft sie in einem Loop, wird die Position in den Loop gefaltet. Nie hinter dem Ende.
 */
export function enginePosition(o: {
  p0: number;
  elapsed: number;
  loop: { a: number; b: number } | null;
  dur: number;
}): number {
  let p = o.p0 + Math.max(0, o.elapsed);
  if (o.loop && p >= o.loop.b)
    p = o.loop.a + ((p - o.loop.a) % (o.loop.b - o.loop.a));
  return Math.min(p, o.dur);
}

/** Trainingsmodus: nach jeder zweiten Runde 5 % schneller bis 100 %. null = Tempo bleibt. */
export const trainingRate = (
  rate: number,
  rounds: number,
  train: boolean,
): number | null =>
  train && rate < 1 && rounds % 2 === 0 ? Math.min(1, rate + 0.05) : null;

/** IN setzen. Liegt OUT nicht mehr hinter IN, wird OUT gelöscht und der Loop beendet. */
export function setLoopIn(o: {
  t: number;
  b: number | null;
  loopOn: boolean;
}): { a: number; b: number | null; loopOn: boolean } {
  const drop = o.b != null && o.b <= o.t + MIN_LOOP;
  return { a: o.t, b: drop ? null : o.b, loopOn: drop ? false : o.loopOn };
}

/** OUT setzen. Wird der Loop durch das Einrasten zu kurz, wird er am Grid auf einen Beat verlängert. */
export function computeLoopOut(o: {
  a: number | null;
  t: number;
  quantize(t: number): number;
  grid: LoopGrid;
}): { b: number; error?: undefined } | { error: string; b?: undefined } {
  if (o.a == null) return { error: "Erst IN setzen" };
  if (o.t <= o.a + MIN_LOOP) return { error: "OUT muss nach IN liegen" };
  let b = o.quantize(o.t);
  if (b <= o.a + MIN_LOOP && o.grid.has) b = o.grid.beatsFrom(o.a, 1);
  return { b };
}

/** Auto-Loop: Start auf dem nächsten Beat, Ende n Beats später (ohne Grid: n Sekunden). */
export function autoLoopRange(o: {
  t: number;
  n: number;
  dur: number;
  grid: LoopGrid;
}): { a: number; b: number } {
  const start = o.grid.has ? o.grid.snap(o.t) : o.t;
  const end = o.grid.has ? o.grid.beatsFrom(start, o.n) : start + o.n;
  return {
    a: clamp(start, 0, Math.max(0, o.dur - 0.2)),
    b: Math.min(o.dur, end),
  };
}

/** Neues OUT, wenn der Loop um factor gestreckt wird (0,5 = halbieren, 2 = verdoppeln). */
export function resizedLoopEnd(o: {
  a: number;
  b: number;
  factor: number;
  dur: number;
  grid: LoopGrid;
}): number {
  const nb = o.grid.has
    ? o.grid.beatsFrom(o.a, o.grid.beatsBetween(o.a, o.b) * o.factor)
    : o.a + (o.b - o.a) * o.factor;
  return clamp(nb, o.a + MIN_LOOP, o.dur);
}

/** Welche Loop-Marke liegt am Finger? Näher als radius Pixel zählt; sind beide nah, gewinnt die nähere. */
export function pickMarker(o: {
  t: number;
  a: number | null;
  b: number | null;
  pxPerSec: number;
  radius?: number;
}): "A" | "B" | null {
  const radius = o.radius ?? 18;
  const near = (x: number | null): x is number =>
    x != null && Math.abs(x - o.t) * o.pxPerSec < radius;
  const nearA = near(o.a);
  const nearB = near(o.b);
  if (
    nearA &&
    (!nearB || Math.abs((o.a ?? 0) - o.t) <= Math.abs((o.b ?? 0) - o.t))
  )
    return "A";
  return nearB ? "B" : null;
}

/** Eine Loop-Marke verschieben. IN bleibt vor OUT und umgekehrt. */
export function dragMarker(o: {
  kind: "A" | "B";
  t: number;
  a: number | null;
  b: number | null;
  dur: number;
}): { a: number | null; b: number | null } {
  if (o.kind === "A")
    return {
      a: clamp(Math.min(o.t, o.b != null ? o.b - MIN_LOOP : 1e9), 0, o.dur),
      b: o.b,
    };
  return { a: o.a, b: clamp(Math.max(o.t, (o.a ?? 0) + MIN_LOOP), 0, o.dur) };
}

/** Tap-Tempo aus den Zeitpunkten der Taps (ms). Eine Pause über maxGap ms beginnt neu. */
export function tapTempo(o: {
  taps: readonly number[];
  now: number;
  maxGap?: number;
}): { taps: number[]; bpm: number | null } {
  const maxGap = o.maxGap ?? 2000;
  const last = o.taps[o.taps.length - 1];
  const kept = last !== undefined && o.now - last > maxGap ? [] : o.taps;
  const next = [...kept, o.now];
  const first = next[0] ?? o.now;
  if (next.length < 2) return { taps: next, bpm: null };
  const interval = (o.now - first) / (next.length - 1);
  return { taps: next, bpm: Math.round((60000 / interval) * 10) / 10 };
}
