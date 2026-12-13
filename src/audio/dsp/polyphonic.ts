/**
 * Polyphones Stimmgerät: alle Saiten gleichzeitig stimmen. Das Spektrum hat 32768 Punkte (1,3 Hz pro Bin), pro Saite
 * werden die ersten Obertöne an der Sollfrequenz gesucht. Die Abweichung kommt aus den gefundenen Spitzen (Parabel-
 * Interpolation), gewichtet nach Pegel über dem Grundrauschen. Reine Rechnung auf Zahlenfeldern.
 */

export interface StringReading {
  readonly active: boolean;
  /** Abweichung in Cent, null wenn die Saite nicht klingt. */
  readonly cents: number | null;
  /** Summe der Spitzenhöhen (dB über Grundrauschen), zum Vergleich mehrerer Saiten. */
  readonly strength?: number;
}

export interface StringState {
  readonly cents: number;
  /** Zeitpunkt (ms) der letzten Messung. */
  readonly seen: number;
  readonly live: boolean;
  /** In diesem Durchgang gemessen. */
  readonly fresh: boolean;
  /** Die letzten Messwerte (Cent) für den Median. */
  readonly recent?: readonly number[];
}

interface Peak {
  k: number;
  prom: number;
  amp: number;
  cents: number;
}

const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

const MAX_HARMONIC = 8;
const MAX_HZ = 3000;
/** Zwei Töne näher als so viele Cent gelten als dieselbe Spitze (Suchfenster ist ±60 Cent, daher zählt nur echtes Zusammenfallen). */
const COLLIDE_CENTS = 50;
/** Suchfenster um jeden Oberton (± Cent). */
const WINDOW_CENTS = 60;
/** Obertöne anderer Saiten, die als Störer zählen (höhere sind zu schwach). */
const COLLIDE_HARMONIC = 5;

/** Spitzen einer Saite an ihren Obertönen. skip(fk) gibt true für Töne, die mit einer anderen Saite zusammenfallen. */
function findPeaks(
  db: Float32Array,
  hz: number,
  f0: number,
  skip: (fk: number) => boolean,
): Peak[] {
  const n = db.length;
  const median = (lo: number, hi: number): number => {
    const a: number[] = [];
    for (let i = lo; i <= hi; i += 2) a.push(at(db, i));
    a.sort((x, y) => x - y);
    return at(a, a.length >> 1);
  };
  const found: Peak[] = [];
  for (let k = 1; k <= MAX_HARMONIC; k++) {
    const fk = f0 * k;
    if (fk > MAX_HZ) break;
    if (skip(fk)) continue;
    const lo = Math.max(
      2,
      Math.floor((fk * Math.pow(2, -WINDOW_CENTS / 1200)) / hz),
    );
    const hi = Math.min(
      n - 3,
      Math.ceil((fk * Math.pow(2, WINDOW_CENTS / 1200)) / hz),
    );
    if (hi <= lo) continue;
    let pi = lo;
    for (let q = lo; q <= hi; q++) if (at(db, q) > at(db, pi)) pi = q;
    if (pi === lo || pi === hi) continue; // kein echter Gipfel im Fenster
    const floor = median(
      Math.max(2, Math.floor((fk * 0.8) / hz)),
      Math.min(n - 3, Math.ceil((fk * 1.25) / hz)),
    );
    const a = at(db, pi - 1);
    const b = at(db, pi);
    const d = at(db, pi + 1);
    const den = a - 2 * b + d;
    const delta = den < 0 ? (0.5 * (a - d)) / den : 0;
    found.push({
      k,
      prom: b - floor,
      amp: b,
      cents: 1200 * Math.log2(((pi + delta) * hz) / fk),
    });
  }
  return found;
}

function judge(found: Peak[]): StringReading {
  const strong = found.filter((x) => x.prom > 14 && x.amp > -95);
  // Eine Saite klingt, wenn mindestens zwei ihrer Obertöne herausragen. Eine einzelne Spitze kann Netzbrummen
  // (50 Hz und Vielfache) oder ein Pfeifen sein.
  const active = strong.length >= 2;
  if (!active) return { active: false, cents: null };
  const strength = strong.reduce((s, x) => s + x.prom, 0);
  // Mittelwert nach Pegel; Ausreißer (Spitzen, die zu einer anderen Quelle gehören) fallen über den Median heraus.
  const sorted = strong.map((x) => x.cents).sort((x, y) => x - y);
  const med = at(sorted, sorted.length >> 1);
  const good = strong.filter((x) => Math.abs(x.cents - med) < 25);
  let sw = 0;
  let sc = 0;
  for (const x of good) {
    const w = x.prom * Math.min(x.k, 4) ** 2;
    sw += w;
    sc += w * x.cents;
  }
  return { active: true, cents: sc / sw, strength };
}

/**
 * Misst, welche Saiten klingen und wie weit sie neben der Sollfrequenz liegen. db ist das Pegelspektrum in dB.
 * Zwei Durchgänge: Zuerst zählen nur Töne, die keine andere Saite überdeckt (Grundton und Obertöne anderer Saiten).
 * Danach dürfen klingende Saiten auch Töne benutzen, die nur mit stillen Saiten zusammenfallen. So bekommt die tiefe
 * E-Saite beim Einzelstimmen alle ihre Obertöne, obwohl h und e1 darüber liegen.
 */
export function analyzeSpectrum(
  db: Float32Array,
  sampleRate: number,
  fftSize: number,
  freqs: readonly number[],
): StringReading[] {
  const hz = sampleRate / fftSize;
  const collides = (
    i: number,
    fk: number,
    maxH: number,
    only?: ReadonlyMap<number, number>,
  ): boolean => {
    for (let j = 0; j < freqs.length; j++) {
      if (j === i || (only && !only.has(j))) continue;
      // mit Sollfrequenz und, wenn bekannt, mit der tatsächlich gemessenen (verstimmten) Lage der klingenden Saite
      const shift = only?.get(j) ?? 0;
      for (let kk = 1; kk <= maxH; kk++) {
        const base = at(freqs, j) * kk;
        const near = only ? WINDOW_CENTS + 5 : COLLIDE_CENTS;
        if (Math.abs(1200 * Math.log2(fk / base)) < near) return true;
        if (only && Math.abs(1200 * Math.log2(fk / base) - shift) < near)
          return true;
      }
    }
    return false;
  };
  const strict = freqs.map((f0, i) =>
    judge(findPeaks(db, hz, f0, (fk) => collides(i, fk, COLLIDE_HARMONIC))),
  );
  const loud = new Map<number, number>();
  strict.forEach((r, i) => {
    if (r.active && r.cents !== null) loud.set(i, r.cents);
  });
  // Zweiter Durchgang: nur Überdeckungen durch klingende Nachbarn zählen. Ein Ton, den nur eine stille Saite teilt,
  // ist frei, ein stiller Nachbar kann ihn nicht erzeugen.
  return freqs.map((f0, i) =>
    judge(findPeaks(db, hz, f0, (fk) => collides(i, fk, MAX_HARMONIC, loud))),
  );
}

/**
 * Glättet die Messungen über die Zeit: ruhig bei kleinen Schwankungen, schnell bei großen Sprüngen. Eine Saite gilt
 * noch 1,5 Sekunden nach der letzten Messung als aktiv.
 */
/** So viele Messungen gehen in den Median ein (bei einer Messung alle 40 ms etwa 0,4 s). */
const RECENT = 9;

export function smoothStrings(
  previous: readonly StringState[],
  readings: readonly StringReading[],
  now: number,
): StringState[] {
  return readings.map((r, i) => {
    const s = previous[i] ?? {
      cents: 0,
      seen: 0,
      live: false,
      fresh: false,
      recent: [],
    };
    let { cents, seen, live } = s;
    let recent = s.recent ?? [];
    if (r.active && r.cents !== null) {
      // nach einer Pause oder bei einem großen Sprung neu beginnen, sonst Median der letzten Werte
      if (!live || Math.abs(r.cents - cents) > 40) recent = [];
      recent = [...recent, r.cents].slice(-RECENT);
      const sorted = [...recent].sort((a, b) => a - b);
      const target = sorted[sorted.length >> 1] ?? r.cents;
      if (!live || recent.length === 1) cents = r.cents;
      else {
        const alpha = Math.min(0.5, 0.09 + Math.abs(target - cents) / 60);
        cents += (target - cents) * alpha;
      }
      seen = now;
      live = true;
    } else if (now - seen > 1500) {
      live = false;
      recent = [];
    }
    return { cents, seen, live, fresh: r.active, recent };
  });
}

/**
 * Chromatisches Stimmgerät: die letzten sieben Töne (MIDI) glätten. Ausreißer (Oktav- oder Sprungfehler) werden
 * verworfen, nur Werte nahe am Median zählen. null, solange weniger als drei Werte zusammenpassen.
 */
export function smoothMidi(history: readonly number[]): number | null {
  const sorted = [...history].sort((x, y) => x - y);
  const med = at(sorted, sorted.length >> 1);
  const good = history.filter((v) => Math.abs(v - med) < 0.4);
  return good.length >= 3
    ? good.reduce((s, v) => s + v, 0) / good.length
    : null;
}

/** Verlauf um einen neuen Wert ergänzen, höchstens sieben Werte. */
export function pushHistory(
  history: readonly number[],
  midi: number,
): number[] {
  const next = [...history, midi];
  if (next.length > 7) next.shift();
  return next;
}

/**
 * Einzelner Ton, bei bekannten Saiten: Das Zeitsignal wird gefenstert und im Spektrum an den Obertönen der Sollsaiten
 * gesucht. Das findet auch tiefe Saiten, deren Grundton das Handy-Mikrofon kaum aufnimmt (es zählen die Obertöne),
 * und kennt keine Oktavfehler. Gibt die stärkste Saite als Frequenz zurück, sonst null.
 */
export function analyzeKnownString(
  buf: Float32Array,
  sampleRate: number,
  freqs: readonly number[],
  fft: (re: Float32Array, im: Float32Array) => void,
): { f: number; string: number; strength: number } | null {
  const n = buf.length;
  let size = 1;
  while (size < n * 4) size <<= 1;
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += at(buf, i);
  mean /= n;
  for (let i = 0; i < n; i++)
    re[i] =
      (at(buf, i) - mean) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  fft(re, im);
  const db = new Float32Array(size / 2);
  for (let i = 0; i < size / 2; i++)
    db[i] = 20 * Math.log10(Math.hypot(at(re, i), at(im, i)) / (n / 4) + 1e-9);
  const r = analyzeSpectrum(db, sampleRate, size, freqs);
  let best: { f: number; string: number; strength: number } | null = null;
  r.forEach((x, i) => {
    if (!x.active || x.cents === null) return;
    const s = x.strength ?? 0;
    if (!best || s > best.strength)
      best = {
        f: at(freqs, i) * Math.pow(2, x.cents / 1200),
        string: i,
        strength: s,
      };
  });
  return best;
}
