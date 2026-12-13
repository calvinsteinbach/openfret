// Chromatic-Anzeige: weich nachlaufende Werte der Nadel (rein). Die Anzeige holt sich bei jedem Bild den nächsten Zustand.
import { isInTune } from './pitch-goal.js?v=81';

/** Ein Ton gilt bis zu so vielen Millisekunden nach der letzten Messung als vorhanden */
export const PRESENT_MS = 450;

/** @typedef {{ note: number | null, cents: number, seen: number, rms: number, disp: number, level: number, amp: number, ok: boolean, phase: number }} Needle */
/** @returns {Needle} */
export const createNeedle = () => ({ note: null, cents: 0, seen: 0, rms: 0, disp: 0, level: 0, amp: 0, ok: false, phase: 0 });

/** Eine Messung übernehmen. Beim ersten Ton springt die Anzeige sofort hin, sonst läuft sie nach. */
export const hear = (n, { goal, cents, rms }, now) => ({ ...n, seen: now, rms: rms || 0, disp: n.note == null ? cents : n.disp, note: goal, cents });

/** Ein Bild weiterrechnen. dt in Sekunden (höchstens 0,1), now in ms. */
export function advance(n, dt, now) {
  const present = n.note != null && now - n.seen < PRESENT_MS;
  const ease = k => Math.min(1, dt * k);
  const level = n.level + ((present ? 1 : 0) - n.level) * ease(present ? 25 : 2.2); // schnell an, langsam aus
  return {
    ...n, level,
    disp: n.disp + (n.cents - n.disp) * ease(14),
    amp: n.amp + ((present ? Math.min(1, n.rms * 14) : 0) - n.amp) * ease(8),
    ok: isInTune(n.cents, n.ok),
    phase: n.phase + n.cents * 0.5 * dt, // Strobe: Drehgeschwindigkeit folgt der Abweichung
    note: level < .02 && !present ? null : n.note,
  };
}
