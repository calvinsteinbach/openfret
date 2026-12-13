import { describe, expect, it } from "vitest";
import {
  createBeatThisEngine,
  type AiWorker,
} from "../../src/ai/BeatThisEngine";
import { createBeatDetector } from "../../src/audio/BeatDetector";

class FakeWorker implements AiWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: { message?: string }) => void) | null = null;
  posted: { message: unknown; transfer: Transferable[] | undefined }[] = [];
  terminated = 0;
  postMessage(message: unknown, transfer?: Transferable[]) {
    this.posted.push({ message, transfer });
  }
  terminate() {
    this.terminated++;
  }
  say(data: unknown) {
    this.onmessage?.({ data });
  }
}
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function setup(model: ArrayBuffer | null = new ArrayBuffer(8)) {
  const worker = new FakeWorker();
  const engine = createBeatThisEngine({
    models: { load: async () => model },
    createWorker: () => worker,
    decodeToMono22k: async () => new Float32Array(100),
    baseUrl: "https://app.test/openfret/",
  });
  return { worker, engine };
}

describe("Beat This! Erkennung", () => {
  it("schickt Audio und Modell an den Worker (übergeben, nicht kopiert) und liefert das Ergebnis", async () => {
    const { worker, engine } = setup();
    const progress: [number, string][] = [];
    const job = engine.detect(new Blob(["x"]), "small0", (p, s) =>
      progress.push([p, s]),
    );
    await tick();
    const sent = worker.posted[0];
    expect((sent?.message as { base: string }).base).toBe(
      "https://app.test/openfret/",
    );
    expect(sent?.transfer).toHaveLength(2);
    worker.say({ type: "progress", p: 0.4, stage: "Takt erkennen" });
    worker.say({ type: "done", beats: [0.5, 1], downs: [0.5] });
    expect(await job.promise).toEqual({ beats: [0.5, 1], downs: [0.5] });
    expect(progress).toEqual([[0.4, "Takt erkennen"]]);
    expect(worker.terminated).toBe(1);
  });

  it("Fehlermeldungen des Workers kommen an", async () => {
    const { worker, engine } = setup();
    const job = engine.detect(new Blob(["x"]), "small0");
    await tick();
    worker.say({ type: "error", error: "kaputt" });
    await expect(job.promise).rejects.toThrow("kaputt");
    expect(worker.terminated).toBe(1);
  });

  it("Worker-Fehler (zum Beispiel nicht genug Speicher) werden gemeldet", async () => {
    const { worker, engine } = setup();
    const job = engine.detect(new Blob(["x"]), "small0");
    await tick();
    worker.onerror?.({ message: "Out of memory" });
    await expect(job.promise).rejects.toThrow("Out of memory");
  });

  it("ohne geladenes Modell gibt es einen klaren Fehler", async () => {
    const { engine } = setup(null);
    await expect(
      engine.detect(new Blob(["x"]), "small0").promise,
    ).rejects.toThrow("Modell nicht geladen");
  });

  it("cancel beendet den Worker und meldet abgebrochen", async () => {
    const { worker, engine } = setup();
    const job = engine.detect(new Blob(["x"]), "small0");
    await tick();
    job.cancel();
    await expect(job.promise).rejects.toThrow("abgebrochen");
    expect(worker.terminated).toBe(1);
  });

  it("cancel vor dem Start verhindert den Worker", async () => {
    const { worker, engine } = setup();
    const job = engine.detect(new Blob(["x"]), "small0");
    job.cancel();
    await expect(job.promise).rejects.toThrow("abgebrochen");
    expect(worker.posted).toHaveLength(0);
  });
});

describe("Klassische Beat-Erkennung im Worker", () => {
  it("übergibt das Signal und gibt das Ergebnis weiter", async () => {
    const w = new FakeWorker();
    const detect = createBeatDetector(() => w);
    const mono = new Float32Array(50);
    const p = detect(mono, 22050);
    expect(w.posted[0]?.message).toEqual({ x: mono, sr: 22050 });
    expect(w.posted[0]?.transfer).toHaveLength(1);
    w.say({ bpm: 100, off: 0.2, conf: 5, beats: 30 });
    expect(await p).toEqual({ bpm: 100, off: 0.2, conf: 5, beats: 30 });
    expect(w.terminated).toBe(1);
  });
  it("Fehler und Worker-Absturz werden abgelehnt", async () => {
    const w1 = new FakeWorker();
    const p1 = createBeatDetector(() => w1)(new Float32Array(2), 22050);
    w1.say({ error: "zu kurz" });
    await expect(p1).rejects.toThrow("zu kurz");
    const w2 = new FakeWorker();
    const p2 = createBeatDetector(() => w2)(new Float32Array(2), 22050);
    w2.onerror?.({});
    await expect(p2).rejects.toThrow("Worker-Fehler");
  });
});
