/** Nachbearbeitung für Beat This! (beat_this/inference.py, model/postprocessor.py "minimal"). */

/** Länge eines Abschnitts in Bildern und Rand, der an den Nahtstellen verworfen wird. */
export const CHUNK = 1500;
export const BORDER = 6;

/** Anfangsbilder der Abschnitte (split_piece). Der erste und letzte Abschnitt reichen über den Rand hinaus. */
export function chunkStarts(frames: number): number[] {
  const starts: number[] = [];
  for (let s = -BORDER; s < frames - BORDER; s += CHUNK - 2 * BORDER)
    starts.push(s);
  if (frames > CHUNK - 2 * BORDER)
    starts[starts.length - 1] = frames - (CHUNK - BORDER);
  return starts;
}

/** Nahe beieinanderliegende Spitzen (Abstand bis width) zu ihrem Mittelwert zusammenfassen. */
export function dedupe(peaks: readonly number[], width = 1): number[] {
  const res: number[] = [];
  const first = peaks[0];
  if (first === undefined) return res;
  let p = first;
  let c = 1;
  for (let i = 1; i < peaks.length; i++) {
    const p2 = peaks[i] ?? 0;
    if (p2 - p <= width) {
      c++;
      p += (p2 - p) / c;
    } else {
      res.push(p);
      p = p2;
      c = 1;
    }
  }
  res.push(p);
  return res;
}

/** Spitzen der Logits: positiv und größter Wert im Umkreis von drei Bildern, dann zusammengefasst. */
export function pickPeaks(logits: ArrayLike<number>): number[] {
  const n = logits.length;
  const out: number[] = [];
  for (let t = 0; t < n; t++) {
    const v = logits[t] ?? 0;
    if (v <= 0) continue;
    let isMax = true;
    for (let k = Math.max(0, t - 3); k <= Math.min(n - 1, t + 3); k++)
      if ((logits[k] ?? 0) > v) {
        isMax = false;
        break;
      }
    if (isMax) out.push(t);
  }
  return dedupe(out);
}

export interface BeatGrid {
  /** Zeiten aller Beats in Sekunden. */
  beats: number[];
  /** Zeiten der Taktanfänge, jeweils auf den nächsten Beat gelegt. */
  downs: number[];
}

/** Aus den Bildpositionen der Spitzen Zeiten machen und jeden Taktanfang auf den nächsten Beat legen. */
export function toBeatGrid(
  beatFrames: readonly number[],
  downFrames: readonly number[],
  fps: number,
): BeatGrid {
  const beats = beatFrames.map((f) => f / fps);
  const downs = [
    ...new Set(
      downFrames.map((f) => {
        const t = f / fps;
        let best = 0;
        let bestDistance = 1e9;
        for (let i = 0; i < beats.length; i++) {
          const d = Math.abs((beats[i] ?? 0) - t);
          if (d < bestDistance) {
            bestDistance = d;
            best = i;
          }
        }
        return beats.length ? (beats[best] ?? t) : t;
      }),
    ),
  ];
  return { beats, downs };
}
