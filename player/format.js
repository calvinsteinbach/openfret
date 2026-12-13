// Texte und Beschriftungen für den Player. Reine Funktionen.
import { canLoop } from './loop-math.js?v=81';

/** Zeit mit Zehntelsekunde: 65,3 -> "1:05.3" */
export const ft = t => { t = Math.max(0, t || 0); return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; };

/**
 * Beschreibung des Loops: "0:02.0 → 0:06.0 · 8 Beats · Runde 3".
 * @param {{a:(number|null), b:(number|null), beat:number, loopOn:boolean, rounds:number}} o beat = Sekunden pro Beat (0 = kein Grid)
 */
export function loopInfo({ a, b, beat, loopOn, rounds }) {
  if (!canLoop(a, b)) return 'kein Loop';
  const len = b - a, beats = len / beat;
  const size = beat ? `${beats.toFixed(beats % 1 ? 1 : 0)} Beats` : `${len.toFixed(1)} s`;
  return `${ft(a)} → ${ft(b)} · ${size}${loopOn && rounds ? ' · Runde ' + rounds : ''}`;
}

/** Beschriftung unter dem Tempo: woher das Grid stammt. auto ist false, true oder ein Text wie "klassisch" oder "neuronal". */
export function bpmLabel({ auto, running }) {
  if (running) return 'erkenne …';
  if (!auto) return 'BPM';
  return 'BPM ' + (auto === true ? 'auto' : String(auto).replace(/^Netz/, 'neuronal').replace(', bearbeitet', ''));
}

/** Ein von Hand verschobenes neuronales Grid wird als "bearbeitet" markiert, alles andere bleibt. */
export const markEdited = auto => /^(Netz|neuronal)$/.test(auto) ? 'neuronal, bearbeitet' : auto;
