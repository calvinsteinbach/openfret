// Tap-Tempo: aus den Zeitpunkten der letzten Tipper das Tempo bestimmen (reine Funktion).
const WINDOW_MS = 2500; // eine längere Pause beginnt von vorn
const KEEP = 6;         // so viele Tipper zählen höchstens

/**
 * @param {number[]} taps bisherige Zeitpunkte in ms
 * @param {number} now Zeitpunkt des neuen Tippers in ms
 * @returns {{ taps: number[], bpm: number | null }} bpm ist null, solange nur ein Tipper vorliegt
 */
export function registerTap(taps, now) {
  const kept = [...taps.filter(t => now - t < WINDOW_MS), now].slice(-KEEP);
  if (kept.length < 2) return { taps: kept, bpm: null };
  const interval = (kept[kept.length - 1] - kept[0]) / (kept.length - 1);
  return { taps: kept, bpm: 60000 / interval };
}
