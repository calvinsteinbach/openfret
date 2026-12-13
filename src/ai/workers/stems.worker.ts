/**
 * Web Worker für die Spurtrennung (HTDemucs): führt das ONNX-Netz mit ONNX Runtime Web (MIT) aus. Die Laufzeit wird erst hier
 * per importScripts aus dem Ordner ort/ der App geladen. Vor- und Nachbearbeitung stehen in models/demucs.
 */
import { SEGMENT, separate, type StemNetwork } from "../models/demucs";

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
  postMessage(message: unknown, transfer?: Transferable[]): void;
}
interface Request {
  left: Float32Array;
  right: Float32Array;
  model: ArrayBuffer;
  /** Adresse der App (Ordner mit ort/), mit Schrägstrich am Ende. */
  base: string;
  threads: number;
}
const scope = self as unknown as Scope;

async function run(msg: Request) {
  importScripts(msg.base + "ort/ort.wasm.min.js");
  ort.env.wasm.wasmPaths = msg.base + "ort/";
  ort.env.wasm.numThreads = msg.threads;
  ort.env.wasm.proxy = false;
  scope.postMessage({ type: "progress", stage: "Modell laden", p: 0 });
  const session = await ort.InferenceSession.create(new Uint8Array(msg.model), {
    executionProviders: ["wasm"],
    // "basic" statt "all": beim 180-MB-Modell dauert die volle Optimierung beim Laden deutlich länger
    graphOptimizationLevel: "basic",
  });
  const network: StemNetwork = {
    async run(wave, spec) {
      const r = await session.run({
        input: new ort.Tensor("float32", wave, [1, 2, SEGMENT]),
        x: new ort.Tensor("float32", spec, [1, 4, 2048, 336]),
      });
      const out = r["output"];
      const time = r["add_67"];
      if (!out || !time) throw new Error("Unerwartete Netzausgabe");
      return { spec: out.data, time: time.data };
    },
  };
  return separate(msg.left, msg.right, network, (p) =>
    scope.postMessage({ type: "progress", stage: "Spuren trennen", p }),
  );
}

scope.onmessage = async (e) => {
  try {
    const stems = await run(e.data);
    const buffers = Object.values(stems).flatMap((ch) =>
      ch.map((a) => a.buffer),
    );
    scope.postMessage({ type: "done", stems }, buffers);
  } catch (err) {
    scope.postMessage({
      type: "error",
      error: String((err as { message?: string } | null)?.message ?? err),
    });
  }
};
