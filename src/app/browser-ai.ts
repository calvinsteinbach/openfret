import { createBeatDetector, type WorkerLike } from "../audio";
import {
  type AiWorker,
  BEAT_THIS_BASE,
  BEAT_THIS_MODELS,
  createBeatThisEngine,
  createIdbBinaryStore,
  createModelManager,
} from "../ai";

export interface BrowserAiOptions {
  /** Adresse der App mit Schrägstrich am Ende (dort liegen nn/-Schlüssel und ort/). */
  baseUrl: string;
  /** Adresse des Workers für die klassische Beat-Erkennung. */
  beatsWorkerUrl: string;
  /** Adresse des Workers für Beat This!. */
  beatThisWorkerUrl: string;
}

/** Audio dekodieren und auf 22,05 kHz mono mischen (Mittel aus allen Kanälen, wie im Original). */
async function decodeToMono22k(blob: Blob): Promise<Float32Array> {
  const w = globalThis as {
    OfflineAudioContext?: typeof OfflineAudioContext;
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  const Context = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  if (!Context) throw new Error("Audio-Dekodierung wird nicht unterstützt");
  const ctx = new Context(1, 1, 22050);
  const data = await blob.arrayBuffer();
  const buf = await new Promise<AudioBuffer>((ok, no) => {
    const r = ctx.decodeAudioData(data, ok, no) as
      Promise<AudioBuffer> | undefined;
    if (r && r.then) r.then(ok, no);
  });
  const out = new Float32Array(buf.length);
  const channels = Array.from({ length: buf.numberOfChannels }, (_, k) =>
    buf.getChannelData(k),
  );
  for (let i = 0; i < buf.length; i++) {
    let v = 0;
    for (const ch of channels) v += ch[i] ?? 0;
    out[i] = v / channels.length;
  }
  return out;
}

/**
 * Früher gab es eine Spurtrennung (HTDemucs, 172 MB). Wer das Modell damals geladen hat, bekommt den Speicher einmalig zurück.
 * Die Datei lag unter denselben Schlüsseln wie die Beat-This!-Modelle (Cache Storage und IndexedDB).
 */
const REMOVED_STEM_FLAG = "of:stem-model-purged";
function purgeRemovedStemModel(): void {
  try {
    if (localStorage.getItem(REMOVED_STEM_FLAG)) return;
    localStorage.setItem(REMOVED_STEM_FLAG, "1");
  } catch {
    return;
  }
  if (typeof caches !== "undefined")
    void caches
      .open("openfret-nn-v1")
      .then((c) =>
        c.delete(new URL("./nn/htdemucs_embedded.onnx", location.href).href),
      )
      .catch(() => undefined);
  void createIdbBinaryStore(indexedDB)
    .delete("htdemucs")
    .catch(() => undefined);
}

/** Die KI-Erkennung der laufenden App, verdrahtet mit Cache Storage, IndexedDB und Web Workern. */
export function createBrowserAi(options: BrowserAiOptions) {
  const models = createModelManager({
    models: BEAT_THIS_MODELS,
    baseUrl: BEAT_THIS_BASE,
    fetch: (url, init) => fetch(url, init),
    caches: typeof caches === "undefined" ? undefined : caches,
    cacheName: "openfret-nn-v1",
    cacheKey: (file) => new URL(`./nn/${file}`, location.href).href,
    store: createIdbBinaryStore(indexedDB),
    sha256: (data) => crypto.subtle.digest("SHA-256", data),
    storage: navigator.storage,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
  });
  const beatThis = createBeatThisEngine({
    models,
    createWorker: () =>
      new Worker(options.beatThisWorkerUrl) as unknown as AiWorker,
    decodeToMono22k,
    baseUrl: options.baseUrl,
  });
  const detectClassic = createBeatDetector(
    () => new Worker(options.beatsWorkerUrl) as unknown as WorkerLike,
  );
  purgeRemovedStemModel();
  return {
    models,
    beatThis,
    detectClassic,
  };
}
