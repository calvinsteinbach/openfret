/** Bewegung für die Stimmgerät-Animationen: Federn, Farben. Reine Rechnung, ohne Browser. */

export interface Spring {
  x: number;
  v: number;
}

/** Feder mit Dämpfung (leichtes Überschwingen). Rechnet in kleinen Schritten, damit lange Bildpausen nichts sprengen. */
export function springStep(
  s: Spring,
  target: number,
  dt: number,
  stiffness = 190,
  damping = 17,
): void {
  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.v += (stiffness * (target - s.x) - damping * s.v) * h;
    s.x += s.v * h;
  }
}

/** Weich auf einen Wert zulaufen, unabhängig von der Bildrate. */
export const approach = (
  x: number,
  target: number,
  rate: number,
  dt: number,
): number => x + (target - x) * (1 - Math.exp(-rate * dt));

export const clamp = (x: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, x));

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Farbton (HSL) zur Abweichung: grün bis 5 Cent, über Gelb bei 20 Cent nach Rot ab 45 Cent. */
export function tuneHue(cents: number): number {
  const a = Math.abs(cents);
  if (a <= 5) return 135;
  if (a <= 20) return lerp(135, 48, (a - 5) / 15);
  return lerp(48, 2, clamp((a - 20) / 25, 0, 1));
}

export const tuneColor = (cents: number, alpha = 1, light = 58): string =>
  `hsla(${tuneHue(cents).toFixed(0)},92%,${light}%,${alpha.toFixed(3)})`;
