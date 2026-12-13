/**
 * Polyphones Stimmgerät: alle Saiten gleichzeitig stimmen. Das Spektrum hat 32768 Punkte (1,3 Hz pro Bin), pro Saite
 * werden die ersten Obertöne an der Sollfrequenz gesucht. Die Abweichung kommt aus den gefundenen Spitzen (Parabel-
 * Interpolation), gewichtet nach Pegel über dem Grundrauschen. Reine Rechnung auf Zahlenfeldern.
 */

export interface StringReading {
  readonly active: boolean;
  /** Abweichung in Cent, null wenn die Saite nicht klingt. */
  readonly cents: number | null;
}

export interface StringState {
  readonly cents: number;
  /** Zeitpunkt (ms) der letzten Messung. */
  readonly seen: number;
  readonly live: boolean;
  /** In diesem Durchgang gemessen. */
  readonly fresh: boolean;
}

interface Peak {
  k: number;
  prom: number;
  amp: number;
  cents: number;
}

const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

/** Misst, welche Saiten klingen und wie weit sie neben der Sollfrequenz liegen. db ist das Pegelspektrum in dB. */
export function analyzeSpectrum(
  db: Float32Array,
  sampleRate: number,
  fftSize: number,
  freqs: readonly number[],
): StringReading[] {
  const hz = sampleRate / fftSize;
  const n = db.length;
  const median = (lo: number, hi: number): number => {
    const a: number[] = [];
    for (let i = lo; i <= hi; i += 2) a.push(at(db, i));
    a.sort((x, y) => x - y);
    return at(a, a.length >> 1);
  };
  const res: StringReading[] = [];
  // Töne, die mit einem Ton einer anderen Saite (bis zum 5. Oberton) auf unter 4 Bins zusammenfallen, werden nicht
  // benutzt (3. Oberton von E2 und Grundton H3, 4. Oberton von E2 und Grundton e4). Dort überlagern sich beide Saiten.
  freqs.forEach((f0, i) => {
    const found: Peak[] = [];
    for (let k = 1; k <= 4; k++) {
      const fk = f0 * k;
      if (fk > 3000) break;
      let hit = false;
      for (let j = 0; j < freqs.length && !hit; j++)
        if (j !== i)
          for (let kk = 1; kk <= 5; kk++)
            if (Math.abs(fk - at(freqs, j) * kk) < 4 * hz) {
              hit = true;
              break;
            }
      if (hit) continue;
      const lo = Math.max(2, Math.floor((fk * Math.pow(2, -60 / 1200)) / hz));
      const hi = Math.min(n - 3, Math.ceil((fk * Math.pow(2, 60 / 1200)) / hz));
      if (hi <= lo) continue;
      let pi = lo;
      for (let q = lo; q <= hi; q++) if (at(db, q) > at(db, pi)) pi = q;
      if (pi === lo || pi === hi) continue; // kein echter Gipfel im Fenster
      const floor = median(
        Math.max(2, Math.floor((fk * 0.8) / hz)),
        Math.min(n - 3, Math.ceil((fk * 1.25) / hz)),
      );
      const prom = at(db, pi) - floor;
      const a = at(db, pi - 1);
      const b = at(db, pi);
      const d = at(db, pi + 1);
      const den = a - 2 * b + d;
      const delta = den < 0 ? (0.5 * (a - d)) / den : 0;
      found.push({
        k,
        prom,
        amp: b,
        cents: 1200 * Math.log2(((pi + delta) * hz) / fk),
      });
    }
    const strong = found.filter((x) => x.prom > 14 && x.amp > -90);
    const f1 = strong.find((x) => x.k === 1 && x.prom > 16);
    const first = strong[0];
    const active =
      !!f1 ||
      strong.length >= 2 ||
      (strong.length === 1 && first !== undefined && first.prom > 24);
    let cents: number | null = null;
    if (active) {
      let sw = 0;
      let sc = 0;
      for (const x of strong) {
        const w = x.prom * x.k * x.k;
        sw += w;
        sc += w * x.cents;
      }
      cents = sc / sw;
    }
    res.push({ active, cents });
  });
  return res;
}

/**
 * Glättet die Messungen über die Zeit: ruhig bei kleinen Schwankungen, schnell bei großen Sprüngen. Eine Saite gilt
 * noch 1,5 Sekunden nach der letzten Messung als aktiv.
 */
export function smoothStrings(
  previous: readonly StringState[],
  readings: readonly StringReading[],
  now: number,
): StringState[] {
  return readings.map((r, i) => {
    const s = previous[i] ?? { cents: 0, seen: 0, live: false, fresh: false };
    let { cents, seen, live } = s;
    if (r.active && r.cents !== null) {
      const delta = Math.abs(r.cents - cents);
      cents = live
        ? cents * (delta > 10 ? 0.4 : 0.72) +
          r.cents * (delta > 10 ? 0.6 : 0.28)
        : r.cents;
      seen = now;
      live = true;
    } else if (now - seen > 1500) live = false;
    return { cents, seen, live, fresh: r.active };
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
