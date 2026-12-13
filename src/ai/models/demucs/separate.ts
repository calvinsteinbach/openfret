/**
 * Trennung eines Stücks in Spuren mit HTDemucs: in überlappende Abschnitte teilen, je Abschnitt das Netz
 * (Wellenform und Spektrogramm hinein, Spektrogramm- und Zeitanteil heraus), Spektrogramm zurückrechnen, Anteile addieren
 * und die Abschnitte mit dreieckiger Gewichtung zusammenfügen (wie apply_model im Original, Überlappung 25 %).
 */
import { BINS, FRAMES, SEGMENT, STEM_NAMES, type StemName } from "./catalog";
import { addInverse, spectrogram } from "./stft";

/** Das Netz hinter einer kleinen Schnittstelle. */
export interface StemNetwork {
  run(
    wave: Float32Array,
    spec: Float32Array,
  ): Promise<{ spec: ArrayLike<number>; time: ArrayLike<number> }>;
}

export type StemProgress = (fraction: number) => void;
export type Stems = Record<StemName, [Float32Array, Float32Array]>;

const OVERLAP = 0.25;
export const STRIDE = Math.floor((1 - OVERLAP) * SEGMENT);

/** Anfänge der Abschnitte für ein Stück der Länge length (Samples). */
export function segmentStarts(length: number): number[] {
  const starts: number[] = [];
  for (let s = 0; s < length; s += STRIDE) starts.push(s);
  return starts;
}

/** Dreiecksgewicht über einen Abschnitt, Maximum 1 (wie in demucs.apply). */
const WEIGHT = (() => {
  const w = new Float32Array(SEGMENT);
  const half = Math.floor(SEGMENT / 2);
  for (let i = 0; i < half; i++) w[i] = i + 1;
  for (let i = half; i < SEGMENT; i++) w[i] = SEGMENT - i;
  const max = Math.max(half, SEGMENT - half);
  for (let i = 0; i < SEGMENT; i++) w[i] = (w[i] ?? 0) / max;
  return w;
})();

/**
 * left und right: Stereosignal bei 44,1 kHz. Liefert vier Stereospuren gleicher Länge.
 * Das Signal wird wie im Original auf Mittelwert 0 und Standardabweichung 1 gebracht und danach zurückgerechnet.
 */
export async function separate(
  left: Float32Array,
  right: Float32Array,
  network: StemNetwork,
  onProgress: StemProgress = () => undefined,
  signal?: AbortSignal,
): Promise<Stems> {
  const n = left.length;
  // Normierung nach dem Mittelwert der Kanäle
  let sum = 0;
  for (let i = 0; i < n; i++) sum += ((left[i] ?? 0) + (right[i] ?? 0)) / 2;
  const mean = n ? sum / n : 0;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = ((left[i] ?? 0) + (right[i] ?? 0)) / 2 - mean;
    sq += d * d;
  }
  const std = Math.sqrt(sq / Math.max(1, n - 1)) || 1;

  const out = Object.fromEntries(
    STEM_NAMES.map((s) => [s, [new Float32Array(n), new Float32Array(n)]]),
  ) as unknown as Stems;
  const weightSum = new Float32Array(n);
  const starts = segmentStarts(n);
  const wave = new Float32Array(2 * SEGMENT);
  const bucket: [Float32Array, Float32Array] = [
    new Float32Array(SEGMENT),
    new Float32Array(SEGMENT),
  ];

  for (let ci = 0; ci < starts.length; ci++) {
    if (signal?.aborted) throw new Error("abgebrochen");
    const start = starts[ci] ?? 0;
    const len = Math.min(SEGMENT, n - start);
    wave.fill(0);
    for (let i = 0; i < len; i++) {
      wave[i] = ((left[start + i] ?? 0) - mean) / std;
      wave[SEGMENT + i] = ((right[start + i] ?? 0) - mean) / std;
    }
    const spec = spectrogram(wave.subarray(0, SEGMENT), wave.subarray(SEGMENT));
    const r = await network.run(wave, spec);
    const perSource = 4 * BINS * FRAMES;
    const specOut = floatView(r.spec);
    for (let s = 0; s < STEM_NAMES.length; s++) {
      bucket[0].fill(0);
      bucket[1].fill(0);
      addInverse(specOut, s * perSource, bucket);
      const time = r.time;
      const dst = out[STEM_NAMES[s] as StemName];
      for (let i = 0; i < len; i++) {
        const w = WEIGHT[i] ?? 0;
        dst[0][start + i] =
          (dst[0][start + i] ?? 0) +
          w * ((bucket[0][i] ?? 0) + (time[s * 2 * SEGMENT + i] ?? 0));
        dst[1][start + i] =
          (dst[1][start + i] ?? 0) +
          w * ((bucket[1][i] ?? 0) + (time[(s * 2 + 1) * SEGMENT + i] ?? 0));
      }
    }
    for (let i = 0; i < len; i++)
      weightSum[start + i] = (weightSum[start + i] ?? 0) + (WEIGHT[i] ?? 0);
    onProgress((ci + 1) / starts.length);
  }
  for (const s of STEM_NAMES) {
    for (const ch of out[s]) {
      for (let i = 0; i < n; i++)
        ch[i] = ((ch[i] ?? 0) / (weightSum[i] || 1)) * std + mean; // zurück auf die ursprüngliche Lautstärke
    }
  }
  return out;
}

const floatView = (a: ArrayLike<number>): Float32Array =>
  a instanceof Float32Array ? a : Float32Array.from(a);
