/**
 * Web Worker für Beat This!: führt das ONNX-Netz mit ONNX Runtime Web (MIT) aus. Die Laufzeit wird erst hier per
 * importScripts aus dem Ordner ort/ der App geladen, nicht vorab. Vor- und Nachbearbeitung stehen in models/beat-this.
 */
import { analyseWithNetwork, type BeatNetwork } from "../models/beat-this";

interface OrtTensor {
  readonly data: ArrayLike<number>;
}
interface OrtSession {
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>>;
}
interface Ort {
  env: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
  InferenceSession: {
    create(
      model: Uint8Array,
      options: { executionProviders: string[]; graphOptimizationLevel: string },
    ): Promise<OrtSession>;
  };
}
declare function importScripts(...urls: string[]): void;
declare const ort: Ort;

interface Scope {
  onmessage: ((e: { data: Request }) => void) | null;
  postMessage(message: unknown): void;
}
interface Request {
  pcm: Float32Array;
  model: ArrayBuffer;
  /** Adresse der App (Ordner mit ort/), mit Schrägstrich am Ende. */
  base: string;
}
const scope = self as unknown as Scope;

async function run(msg: Request) {
  importScripts(msg.base + "ort/ort.wasm.min.js");
  ort.env.wasm.wasmPaths = msg.base + "ort/";
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  const loadNetwork = async (): Promise<BeatNetwork> => {
    const session = await ort.InferenceSession.create(
      new Uint8Array(msg.model),
      {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      },
    );
    return {
      async run(chunk, shape) {
        const r = await session.run({
          spect: new ort.Tensor("float32", chunk, [...shape]),
        });
        const beat = r["beat"];
        const downbeat = r["downbeat"];
        if (!beat || !downbeat) throw new Error("Unerwartete Netzausgabe");
        return { beat: beat.data, downbeat: downbeat.data };
      },
    };
  };
  return analyseWithNetwork(msg.pcm, loadNetwork, (stage, p) =>
    scope.postMessage({ type: "progress", stage, p }),
  );
}

scope.onmessage = async (e) => {
  try {
    scope.postMessage({ type: "done", ...(await run(e.data)) });
  } catch (err) {
    scope.postMessage({
      type: "error",
      error: String((err as { message?: string } | null)?.message ?? err),
    });
  }
};
