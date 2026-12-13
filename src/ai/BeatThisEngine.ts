/** Erkennung mit Beat This! auf dem Gerät: Modell holen, Audio auf 22,05 kHz mono bringen, im Worker rechnen. */
import type { ModelManager } from "./ModelManager";
import type { BeatGrid } from "./models/beat-this";

export interface AiWorker {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
  terminate(): void;
}

export interface BeatThisDeps {
  models: Pick<ModelManager, "load">;
  createWorker(): AiWorker;
  /** Audio dekodieren und auf 22,05 kHz mono mischen (Mittel aller Kanäle, wie im Original). */
  decodeToMono22k(blob: Blob): Promise<Float32Array>;
  /** Adresse der App mit Schrägstrich am Ende (Ort der ONNX-Laufzeit im Ordner ort/). */
  baseUrl: string;
}

export interface BeatThisJob {
  promise: Promise<BeatGrid>;
  cancel(): void;
}

type WorkerMessage =
  | { type: "progress"; p: number; stage: string }
  | ({ type: "done" } & BeatGrid)
  | { type: "error"; error: string };

export function createBeatThisEngine(deps: BeatThisDeps) {
  /** Liefert Beats und Taktanfänge in Sekunden. cancel() bricht ab (Meldung "abgebrochen"). */
  function detect(
    blob: Blob,
    modelId: string,
    onProgress?: (fraction: number, stage: string) => void,
  ): BeatThisJob {
    let worker: AiWorker | null = null;
    let dead = false;
    let rejectAll: ((e: Error) => void) | null = null;
    const promise = (async () => {
      const model = await deps.models.load(modelId);
      if (!model) throw new Error("Modell nicht geladen");
      const pcm = await deps.decodeToMono22k(blob);
      return new Promise<BeatGrid>((ok, no) => {
        rejectAll = no;
        if (dead) return no(new Error("abgebrochen"));
        const w = (worker = deps.createWorker());
        w.onmessage = (e) => {
          const d = e.data as WorkerMessage;
          if (d.type === "progress") onProgress?.(d.p, d.stage);
          else {
            w.terminate();
            if (d.type === "done") ok({ beats: d.beats, downs: d.downs });
            else no(new Error(d.error));
          }
        };
        w.onerror = (e) => {
          w.terminate();
          no(new Error(e.message || "Worker-Fehler"));
        };
        w.postMessage({ pcm, model, base: deps.baseUrl }, [pcm.buffer, model]);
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
  return { detect };
}

export type BeatThisEngine = ReturnType<typeof createBeatThisEngine>;
