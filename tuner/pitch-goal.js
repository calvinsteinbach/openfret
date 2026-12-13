// Stimmgerät: aus einem gehörten Ton den Zielton und die Abweichung bestimmen (rein).
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Haltezone: Einmal im grünen Bereich, bleibt eine Saite grün, bis sie 5,5 Cent abweicht (sonst gilt 3,2 Cent). */
export const isInTune = (cents, wasInTune) => Math.abs(cents) < (wasInTune ? 5.5 : 3.2);

/**
 * @param {{ midi: number, offset: number, a4: number, notes: number[], target: number | null }} p
 *   midi: gehörter Ton, offset: Verschiebung auf A4 = 440 (siehe a4Offset), notes: MIDI-Nummern der Saiten, target: von Hand gewählter Zielton
 * @returns {{ goal: number, cents: number, hz: number }} Zielton, Abweichung in Cent (−50 bis 50) und gehörte Frequenz
 */
export function evaluatePitch({ midi, offset, a4, notes, target }) {
  const m = midi + offset;
  let goal = target;
  if (goal == null) goal = notes.length ? notes.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a)) : Math.round(m);
  if (Math.abs(goal - m) > 1.5) goal = Math.round(m); // weit weg: nächster Halbton
  return { goal, cents: clamp((m - goal) * 100, -50, 50), hz: a4 * Math.pow(2, (m - 69) / 12) };
}

/** Text unter der Anzeige: "440.0 Hz · +3 Cent" */
export const readout = ({ hz, cents }) => `${hz.toFixed(1)} Hz · ${cents > 0 ? '+' : ''}${Math.round(cents)} Cent`;
