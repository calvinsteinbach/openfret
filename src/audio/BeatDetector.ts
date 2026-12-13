import type { BeatAnalysis, BeatAnalysisResult } from "./dsp/beat-tracking";

/** Der Teil eines Web Workers, den die Erkennung braucht. */
export interface WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
  terminate(): void;
}

/**
 * Klassische Beat-Erkennung im Worker. Das Signal wird übergeben (nicht kopiert), danach ist mono im Aufrufer leer.
 * Der Worker wird nach der Antwort beendet.
 */
export function createBeatDetector(createWorker: () => WorkerLike) {
  return (mono: Float32Array, sampleRate: number): Promise<BeatAnalysis> =>
    new Promise((ok, no) => {
      const w = createWorker();
      w.onmessage = (e) => {
        w.terminate();
        const r = e.data as BeatAnalysisResult;
        if ("error" in r) no(new Error(r.error));
        else ok(r);
      };
      w.onerror = (e) => {
        w.terminate();
        no(new Error(e.message || "Worker-Fehler"));
      };
      w.postMessage({ x: mono, sr: sampleRate }, [mono.buffer]);
    });
}
