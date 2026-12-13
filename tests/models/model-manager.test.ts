import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createModelManager,
  type BinaryStore,
} from "../../src/ai/ModelManager";
import type { ModelSpec } from "../../src/ai/models/beat-this/catalog";

const DATA = new Uint8Array(1000).map((_, i) => (i * 7) % 256);
const SHA = createHash("sha256").update(DATA).digest("hex");
const SPEC: ModelSpec = {
  id: "m",
  label: "Test",
  file: "m.onnx",
  bytes: DATA.length,
  sha: SHA,
  note: "",
};

class FakeCache {
  items = new Map<string, Response>();
  failPut = false;
  async match(req: Request) {
    return this.items.get(req.url)?.clone();
  }
  async put(req: Request, res: Response) {
    if (this.failPut) throw new Error("voll");
    this.items.set(req.url, res);
  }
  async delete(req: Request) {
    return this.items.delete(req.url);
  }
}
class MemoryStore implements BinaryStore {
  map = new Map<string, ArrayBuffer>();
  failPut = false;
  async get(id: string) {
    return this.map.get(id);
  }
  async put(id: string, d: ArrayBuffer) {
    if (this.failPut) throw new Error("voll");
    this.map.set(id, d);
  }
  async delete(id: string) {
    this.map.delete(id);
  }
}

let cache: FakeCache;
let store: MemoryStore;
let persisted = 0;
let served: {
  url: string;
  headers?: Record<string, string>;
  body: Uint8Array;
  status: number;
};
let hang = false;
function manager() {
  return createModelManager({
    models: { m: SPEC },
    baseUrl: "https://example.test/models/",
    fetch: async (url, init) => {
      if (init?.signal?.aborted)
        throw new DOMException("abgebrochen", "AbortError");
      served.url = url;
      const chunks = [served.body.slice(0, 300), served.body.slice(300)];
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          chunks.forEach((x) => c.enqueue(x));
          c.close();
        },
      });
      return new Response(body, {
        status: served.status,
        headers: { "content-length": String(served.body.length) },
      });
    },
    caches: hang
      ? ({
          open: () => new Promise(() => undefined),
        } as unknown as CacheStorage)
      : ({ open: async () => cache } as unknown as CacheStorage),
    cacheName: "test-cache",
    cacheKey: (f) => "https://app.test/openfret/nn/" + f,
    store,
    sha256: (d) => crypto.subtle.digest("SHA-256", d),
    storage: {
      persist: async () => (persisted++, true),
      persisted: async () => true,
    },
    setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 20)),
  });
}
beforeEach(() => {
  cache = new FakeCache();
  store = new MemoryStore();
  persisted = 0;
  hang = false;
  served = { url: "", body: DATA, status: 200 };
});

describe("Modell laden", () => {
  it("lädt, meldet Fortschritt, prüft und legt in beiden Ablagen ab", async () => {
    const m = manager();
    const progress: number[] = [];
    await m.download("m", (p) => progress.push(p));
    expect(served.url).toBe("https://example.test/models/m.onnx");
    expect(progress.at(-1)).toBe(1);
    expect(progress[0]).toBeCloseTo(0.3, 5);
    expect(cache.items.has("https://app.test/openfret/nn/m.onnx")).toBe(true);
    expect(store.map.get("m")?.byteLength).toBe(1000);
    expect(persisted).toBe(1);
    expect(await m.has("m")).toBe(true);
    expect(new Uint8Array((await m.load("m")) ?? new ArrayBuffer(0))).toEqual(
      DATA,
    );
  });

  it("verwirft Dateien mit falscher Prüfsumme, ohne etwas zu speichern", async () => {
    served.body = DATA.map((v) => v ^ 1);
    await expect(manager().download("m")).rejects.toThrow("Prüfsumme");
    expect(cache.items.size).toBe(0);
    expect(store.map.size).toBe(0);
  });

  it("verwirft Dateien mit falscher Größe", async () => {
    served.body = DATA.slice(0, 900);
    await expect(manager().download("m")).rejects.toThrow("Prüfsumme");
    expect(store.map.size).toBe(0);
  });

  it("meldet HTTP-Fehler", async () => {
    served.status = 404;
    await expect(manager().download("m")).rejects.toThrow("404");
  });

  it("Abbruch über signal", async () => {
    const ctl = new AbortController();
    ctl.abort();
    await expect(
      manager().download("m", undefined, ctl.signal),
    ).rejects.toThrow();
    expect(store.map.size).toBe(0);
  });

  it("genügt eine Ablage, klappt es; fehlen beide, gibt es einen Fehler", async () => {
    cache.failPut = true;
    await manager().download("m");
    expect(store.map.size).toBe(1);
    store.map.clear();
    cache.failPut = true;
    store.failPut = true;
    await expect(manager().download("m")).rejects.toThrow(
      "Speichern nicht möglich",
    );
  });
});

describe("Ablagen", () => {
  it("stellt einen fehlenden Cache-Eintrag aus IndexedDB wieder her", async () => {
    store.map.set("m", DATA.slice().buffer);
    const m = manager();
    expect(await m.has("m")).toBe(true);
    expect(cache.items.size).toBe(0);
    expect(new Uint8Array((await m.load("m")) ?? new ArrayBuffer(0))).toEqual(
      DATA,
    );
    expect(cache.items.size).toBe(1);
  });

  it("ignoriert beschädigte Einträge mit falscher Größe", async () => {
    store.map.set("m", new ArrayBuffer(10));
    expect(await manager().has("m")).toBe(false);
    expect(await manager().load("m")).toBeNull();
  });

  it("hängt der Cache, antwortet has trotzdem rechtzeitig (Zeitlimit)", async () => {
    hang = true;
    store.map.set("m", DATA.slice().buffer);
    expect(await manager().has("m")).toBe(true);
    hang = true;
    store.map.clear();
    expect(await manager().has("m")).toBe(false);
  });

  it("remove löscht aus beiden Ablagen, unbekannte Modelle werfen", async () => {
    const m = manager();
    await m.download("m");
    await m.remove("m");
    expect(await m.has("m")).toBe(false);
    expect(cache.items.size + store.map.size).toBe(0);
    await expect(m.download("gibtsnicht")).rejects.toThrow(
      "Unbekanntes Modell",
    );
  });

  it("persisted fragt den Browser", async () => {
    expect(await manager().persisted()).toBe(true);
  });
});
