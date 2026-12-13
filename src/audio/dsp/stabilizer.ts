/**
 * Beruhigt die Messreihe des chromatischen Stimmgeräts, wie es gute Tuner tun:
 * 1. Ausreißer (Oktav- und Sprungfehler) fliegen über den Median der letzten Werte heraus.
 * 2. Note-Lock: Eine andere Note wird erst nach mehreren übereinstimmenden Messungen angenommen.
 * 3. Innerhalb der Note wird in Cent geglättet, ruhig bei kleinen Schwankungen und schnell bei echten Änderungen.
 * 4. Bei Stille oder einem großen Sprung wird zurückgesetzt, damit ein Saitenwechsel sofort greift.
 * Reine Rechnung, ohne Browser. Die Zeit kommt von außen.
 */

export interface StabilizerOptions {
  /** Länge des Medianfensters (Messungen) */
  window?: number;
  /** So viele übereinstimmende Messungen braucht eine neue Note */
  confirm?: number;
  /** Pause ohne Messung (ms), nach der alles zurückgesetzt wird */
  gapMs?: number;
  /** Basisstärke der Glättung (0 bis 1), kleiner ist ruhiger */
  smoothing?: number;
}

export interface Stabilizer {
  /** Neue Messung (MIDI mit Nachkommastellen) oder null. Gibt den beruhigten Ton oder null zurück. */
  push(midi: number | null, nowMs: number): number | null;
  reset(): void;
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
};

export function createStabilizer(opts: StabilizerOptions = {}): Stabilizer {
  const size = opts.window ?? 9;
  const confirm = opts.confirm ?? 3;
  const gapMs = opts.gapMs ?? 300;
  const base = opts.smoothing ?? 0.14;
  let hist: number[] = []; // Abweichung in Cent zur gesperrten Note
  let note: number | null = null;
  let shown = 0; // geglättete Abweichung in Cent
  let lastAt = -Infinity;
  let cand: { note: number; n: number } | null = null;
  let misses = 0;

  const reset = (): void => {
    hist = [];
    note = null;
    shown = 0;
    cand = null;
    misses = 0;
  };

  return {
    reset,
    push(midi, now) {
      if (midi === null) {
        misses++;
        // kurze Lücken (Anschlag, Abklingen) überbrücken, lange setzen zurück
        if (now - lastAt > gapMs) reset();
        return note === null ? null : note + shown / 100;
      }
      if (now - lastAt > gapMs) reset();
      lastAt = now;
      misses = 0;
      const n = Math.round(midi);
      if (note === null) {
        note = n;
        hist = [];
        shown = (midi - n) * 100;
      }
      if (n !== note) {
        // andere Note: erst nach mehreren gleichen Messungen, bei klarem Sprung (> 70 Cent) schneller
        if (cand && cand.note === n) cand.n++;
        else cand = { note: n, n: 1 };
        if (cand.n >= confirm) {
          note = n;
          hist = [];
          shown = (midi - n) * 100;
          cand = null;
        }
        // bis zur Bestätigung weiter die alte Note anzeigen (Abweichung relativ zu ihr)
        return note + shown / 100;
      }
      cand = null;
      const dev = (midi - note) * 100;
      hist.push(dev);
      if (hist.length > size) hist.shift();
      // Ausreißer: weit weg vom Median der letzten Werte
      const med = median(hist);
      if (hist.length >= 4 && Math.abs(dev - med) > 30)
        return note + shown / 100;
      const target = hist.length >= 3 ? med : dev;
      const delta = Math.abs(target - shown);
      // adaptiv: wenig Bewegung ruhig, echte Änderung schneller nachziehen
      const alpha = Math.min(0.6, base + delta / 60);
      shown += (target - shown) * alpha;
      return note + shown / 100;
    },
  };
}
