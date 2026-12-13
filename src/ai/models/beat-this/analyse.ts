import {
  BORDER,
  CHUNK,
  chunkStarts,
  pickPeaks,
  toBeatGrid,
  type BeatGrid,
} from "./postprocess";
import { FPS, N_MELS, logMel } from "./preprocess";

/** Das Netz, hinter einer kleinen Schnittstelle: ein Abschnitt Spektrogramm hinein, Logits für Beat und Taktanfang heraus. */
export interface BeatNetwork {
  run(
    chunk: Float32Array,
    shape: readonly [number, number, number],
  ): Promise<{ beat: ArrayLike<number>; downbeat: ArrayLike<number> }>;
}

export type ProgressFn = (stage: string, fraction: number) => void;

/**
 * Takt und Taktanfänge eines Tracks. pcm: 22,05 kHz mono. Das Netz wird erst nach dem Spektrogramm geladen
 * (loadNetwork), damit die Oberfläche früh Fortschritt sieht. Bricht ab, wenn signal ausgelöst wird.
 */
export async function analyseWithNetwork(
  pcm: Float32Array,
  loadNetwork: () => Promise<BeatNetwork>,
  onProgress: ProgressFn = () => undefined,
  signal?: AbortSignal,
): Promise<BeatGrid> {
  const { spect, frames } = logMel(pcm, (p) =>
    onProgress("Spektrogramm", p * 0.1),
  );
  onProgress("Modell laden", 0.1);
  const network = await loadNetwork();
  const beat = new Float32Array(frames).fill(-1000);
  const down = new Float32Array(frames).fill(-1000);
  const starts = chunkStarts(frames);
  // keep_first: von hinten nach vorn schreiben, damit frühere Abschnitte spätere überschreiben
  for (let ci = starts.length - 1; ci >= 0; ci--) {
    if (signal?.aborted) throw new Error("abgebrochen");
    const st = starts[ci] ?? 0;
    const input = new Float32Array(CHUNK * N_MELS);
    for (let t = 0; t < CHUNK; t++) {
      const src = st + t;
      if (src >= 0 && src < frames)
        input.set(spect.subarray(src * N_MELS, (src + 1) * N_MELS), t * N_MELS);
    }
    const r = await network.run(input, [1, CHUNK, N_MELS]);
    for (let t = BORDER; t < CHUNK - BORDER; t++) {
      const dst = st + t;
      if (dst >= 0 && dst < frames) {
        beat[dst] = r.beat[t] ?? 0;
        down[dst] = r.downbeat[t] ?? 0;
      }
    }
    onProgress(
      "Takt erkennen",
      0.1 + (0.9 * (starts.length - ci)) / starts.length,
    );
  }
  return toBeatGrid(pickPeaks(beat), pickPeaks(down), FPS);
}
