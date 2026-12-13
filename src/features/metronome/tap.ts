/** Tap-Tempo: aus den Zeitpunkten der letzten Tipper das Tempo bestimmen (reine Funktion). */
const WINDOW_MS = 2500; // eine längere Pause beginnt von vorn
const KEEP = 6; // so viele Tipper zählen höchstens

export interface TapResult {
  taps: number[];
  /** null, solange nur ein Tipper vorliegt */
  bpm: number | null;
}

/** taps: bisherige Zeitpunkte in ms, now: Zeitpunkt des neuen Tippers in ms. */
export function registerTap(taps: readonly number[], now: number): TapResult {
  const kept = [...taps.filter((t) => now - t < WINDOW_MS), now].slice(-KEEP);
  const first = kept[0] ?? now;
  const last = kept[kept.length - 1] ?? now;
  if (kept.length < 2) return { taps: kept, bpm: null };
  return { taps: kept, bpm: 60000 / ((last - first) / (kept.length - 1)) };
}
