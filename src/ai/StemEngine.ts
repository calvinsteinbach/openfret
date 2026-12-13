/** Spurtrennung auf dem Gerät: Modell holen, Audio auf 44,1 kHz Stereo bringen, im Worker rechnen. */
import type { AiWorker } from "./BeatThisEngine";
import type { ModelManager } from "./ModelManager";
import type { Stems } from "./models/demucs";

export interface StemEngineDeps {
  models: Pick<ModelManager, "load">;
  createWorker(): AiWorker;
  /** Audio dekodieren und auf 44,1 kHz Stereo bringen (Mono wird auf beide Kanäle gelegt). */
  decodeToStereo44k(blob: Blob): Promise<[Float32Array, Float32Array]>;
  /** Adresse der App mit Schrägstrich am Ende (Ort der ONNX-Laufzeit im Ordner ort/). */
  baseUrl: string;
  /** Rechenkerne für die Laufzeit (mehr als einer nur mit Cross-Origin-Isolation). */
  threads(): number;
}

export interface StemJob {
  promise: Promise<Stems>;
  cancel(): void;
}

type WorkerMessage =
  | { type: "progress"; p: number; stage: string }
  | { type: "done"; stems: Stems }
  | { type: "error"; error: string };

export function createStemEngine(deps: StemEngineDeps) {
  /** Liefert vier Stereospuren. cancel() bricht ab (Meldung "abgebrochen"). */
  function separate(
    blob: Blob,
    modelId: string,
    onProgress?: (fraction: number, stage: string) => void,
  ): StemJob {
    let worker: AiWorker | null = null;
    let dead = false;
    let rejectAll: ((e: Error) => void) | null = null;
    const promise = (async () => {
      onProgress?.(0, "Audio vorbereiten");
      const [left, right] = await deps.decodeToStereo44k(blob);
      if (dead) throw new Error("abgebrochen");
      const model = await deps.models.load(modelId);
      if (!model) throw new Error("Modell nicht geladen");
      return new Promise<Stems>((ok, no) => {
        rejectAll = no;
        if (dead) return no(new Error("abgebrochen"));
        const w = (worker = deps.createWorker());
        w.onmessage = (e) => {
          const d = e.data as WorkerMessage;
          if (d.type === "progress") onProgress?.(d.p, d.stage);
          else {
            w.terminate();
            if (d.type === "done") ok(d.stems);
            else no(new Error(d.error));
          }
        };
        w.onerror = (e) => {
          w.terminate();
          no(new Error(e.message || "Worker-Fehler"));
        };
        w.postMessage(
          { left, right, model, base: deps.baseUrl, threads: deps.threads() },
          [left.buffer, right.buffer, model],
        );
      });
    })();
    return {
      promise,
      cancel() {
        dead = true;
        worker?.terminate();
        rejectAll?.(new Error("abgebrochen"));
      },
    };
  }
  return { separate };
}

export type StemEngine = ReturnType<typeof createStemEngine>;
