/** Bewegung für die Stimmgerät-Animationen: Federn, Farben, Funken. Reine Rechnung, ohne Browser. */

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

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  hue: number;
}

/** Funken aus einem Punkt: gleichmäßig im Winkelbereich, mit Streuung in Tempo und Lebensdauer. */
export function burst(
  sparks: Spark[],
  x: number,
  y: number,
  count: number,
  speed: number,
  hues: readonly number[],
  from = 0,
  to = Math.PI * 2,
  random: () => number = Math.random,
): void {
  for (let i = 0; i < count; i++) {
    const a = lerp(from, to, random());
    const s = speed * (0.35 + 0.65 * random());
    sparks.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0,
      max: 0.7 + random() * 0.9,
      size: 1.2 + random() * 2.4,
      hue: hues[Math.floor(random() * hues.length)] ?? 135,
    });
  }
  if (sparks.length > 400) sparks.splice(0, sparks.length - 400);
}

/** Funken bewegen, mit Schwerkraft und Luftwiderstand. Abgelaufene werden entfernt. */
export function stepSparks(sparks: Spark[], dt: number, gravity = 90): void {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    if (!p) continue;
    p.life += dt;
    if (p.life >= p.max) {
      sparks.splice(i, 1);
      continue;
    }
    p.vx *= Math.exp(-1.6 * dt);
    p.vy = p.vy * Math.exp(-1.6 * dt) + gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

/** Kleiner Verlauf: neue Punkte vorn, ältere werden schwächer; nur die letzten max. */
export function pushTrail<T>(trail: T[], item: T, max: number): void {
  trail.unshift(item);
  if (trail.length > max) trail.length = max;
}
