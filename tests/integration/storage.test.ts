import { beforeEach, describe, expect, it } from "vitest";
import { createStorage, type AppStorage } from "../../src/storage";
import { parseBackup } from "../../src/storage/backup/backup";
import { DEFAULT_SETTINGS } from "../../src/storage/repositories/settings";
import { createFakeIndexedDB, type FakeFactory } from "../helpers/fake-idb";

class MemoryStorage {
  private data = new Map<string, string>();
  getItem = (k: string): string | null => this.data.get(k) ?? null;
  setItem = (k: string, v: string): void => void this.data.set(k, v);
  removeItem = (k: string): void => void this.data.delete(k);
}

let idb: FakeFactory;
let local: MemoryStorage;
let storage: AppStorage;
const make = (): AppStorage =>
  createStorage({ indexedDB: idb, localStorage: local, now: () => 1234 });
beforeEach(() => {
  idb = createFakeIndexedDB();
  local = new MemoryStorage();
  storage = make();
});

describe("Songs", () => {
  it("speichert, liest, überschreibt und löscht; updatedAt kommt vom Speichern", async () => {
    await storage.songs.put({ id: "a", title: "A", extra: { x: 1 } });
    expect(await storage.songs.get("a")).toEqual({
      id: "a",
      title: "A",
      extra: { x: 1 },
      updatedAt: 1234,
    });
    await storage.songs.put({ id: "a", title: "A2" });
    expect((await storage.songs.all()).map((s) => s.title)).toEqual(["A2"]);
    await storage.songs.del("a");
    expect(await storage.songs.get("a")).toBeUndefined();
    await storage.songs.put({ id: "b" });
    await storage.songs.clear();
    expect(await storage.songs.all()).toEqual([]);
  });

  it("abgebrochenes Speichern meldet den Fehler und lässt den alten Stand", async () => {
    await storage.songs.put({ id: "a", title: "alt" });
    idb.failNextWrite();
    await expect(storage.songs.put({ id: "a", title: "neu" })).rejects.toThrow(
      "QuotaExceededError",
    );
    expect((await storage.songs.get("a"))?.title).toBe("alt");
    await storage.songs.put({ id: "a", title: "danach" });
    expect((await storage.songs.get("a"))?.title).toBe("danach");
  });
});

describe("Dateien", () => {
  it("legt Dateien als ArrayBuffer ab und liefert sie wieder als Blob", async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3, 250])], {
      type: "audio/wav",
    });
    await storage.files.put({ id: "f", name: "x.wav", size: 4, blob });
    const raw = idb.dump("openfret", "files")[0] as Record<string, unknown>;
    expect(raw.blob).toBeUndefined();
    expect(raw.type).toBe("audio/wav");
    expect(raw.buf).toBeInstanceOf(ArrayBuffer);
    const back = await storage.files.get("f");
    expect(back?.type).toBe("audio/wav");
    expect([
      ...new Uint8Array(
        (await back?.blob?.arrayBuffer()) ?? new ArrayBuffer(0),
      ),
    ]).toEqual([1, 2, 3, 250]);
    expect(await storage.files.count()).toBe(1);
  });

  it("liest ältere Einträge mit Blob unverändert", async () => {
    const blob = new Blob(["abc"], { type: "text/plain" });
    idb.seed("openfret", 1, "files", [{ id: "old", name: "alt.txt", blob }]);
    const f = await storage.files.get("old");
    expect(await f?.blob?.text()).toBe("abc");
  });

  it("ohne Blob bleibt der Eintrag wie übergeben", async () => {
    await storage.files.put({ id: "m", name: "nur Name" });
    expect(await storage.files.get("m")).toEqual({ id: "m", name: "nur Name" });
  });
});

describe("Migrationen", () => {
  it("legt bei einer neuen Datenbank beide Speicher an", async () => {
    await storage.songs.put({ id: "a" });
    await storage.files.put({ id: "f" });
    expect(idb.dump("openfret", "songs")).toHaveLength(1);
    expect(idb.dump("openfret", "files")).toHaveLength(1);
  });

  it("öffnet eine vorhandene Version-1-Datenbank mit Altdaten, ohne sie anzutasten", async () => {
    idb.seed("openfret", 1, "songs", [
      {
        id: "s1",
        title: "Alt",
        text: "[C]x",
        kind: "chordpro",
        tracks: ["f1"],
        loops: [{ id: "l", name: "L", a: 1, b: 2, file: "f1" }],
        deck: { f1: { bpm: 100, off: 0.5, cues: [null, null, null, null] } },
        createdAt: 5,
      },
    ]);
    idb.seed("openfret", 1, "files", [
      {
        id: "f1",
        name: "t.mp3",
        type: "audio/mpeg",
        size: 3,
        buf: new Uint8Array([9, 9, 9]).buffer,
      },
    ]);
    expect(await storage.songs.all()).toHaveLength(1);
    expect((await storage.songs.get("s1"))?.deck).toEqual({
      f1: { bpm: 100, off: 0.5, cues: [null, null, null, null] },
    });
    expect((await storage.files.get("f1"))?.type).toBe("audio/mpeg");
  });
});

describe("Einstellungen", () => {
  it("liefert Standardwerte und mischt gespeicherte darüber, auch unbekannte Schlüssel", () => {
    expect(storage.settings.get()).toEqual(DEFAULT_SETTINGS);
    const s = storage.settings.set({ theme: "dark", quant: false });
    expect(s.theme).toBe("dark");
    expect(storage.settings.get().quant).toBe(false);
    expect(storage.settings.get().a4).toBe(440);
    storage.settings.reset();
    expect(storage.settings.get()).toEqual(DEFAULT_SETTINGS);
  });
  it.each(["{kaputt", "5", "[1,2]", "null"])(
    "unlesbarer Inhalt %s ergibt Standardwerte",
    (raw) => {
      local.setItem("of:settings", raw);
      expect(storage.settings.get()).toEqual(DEFAULT_SETTINGS);
    },
  );
});

describe("Sicherung", () => {
  const seedAll = async (): Promise<void> => {
    await storage.songs.put({
      id: "s1",
      title: "Eins",
      tracks: ["f1"],
      fileId: "f1",
    });
    await storage.files.put({
      id: "f1",
      name: "a.wav",
      type: "audio/wav",
      size: 3,
      blob: new Blob([new Uint8Array([0, 128, 255])], { type: "audio/wav" }),
    });
    storage.settings.set({ theme: "dark" });
  };

  it("Export mit Dateien und Import in einen leeren Speicher gibt dasselbe zurück", async () => {
    await seedAll();
    const doc = JSON.parse(await (await storage.exportBackup(true)).text());
    expect(doc).toMatchObject({
      app: "OpenFret",
      version: 1,
      settings: { theme: "dark" },
    });
    expect(doc.files[0]).toMatchObject({
      id: "f1",
      name: "a.wav",
      type: "audio/wav",
      size: 3,
      data: "AID/",
    });

    idb = createFakeIndexedDB();
    local = new MemoryStorage();
    storage = make();
    const res = await storage.importBackup(
      await storage
        .exportBackup(true)
        .catch(() => new Blob([JSON.stringify(doc)])),
    );
    expect(res).toEqual({ songs: 0, files: 0 }); // leerer Speicher exportiert nichts
    const res = await storage.importBackup(new Blob([JSON.stringify(doc)]));
    expect(res).toEqual({ songs: 1, files: 1 });
    expect((await storage.songs.get("s1"))?.title).toBe("Eins");
    const bytes = new Uint8Array(
      (await (await storage.files.get("f1"))?.blob?.arrayBuffer()) ??
        new ArrayBuffer(0),
    );
    expect([...bytes]).toEqual([0, 128, 255]);
    expect(storage.settings.get().theme).toBe("dark");
  });

  it("Export ohne Dateien entfernt Verweise auf Spuren", async () => {
    await seedAll();
    const doc = JSON.parse(await (await storage.exportBackup(false)).text());
    expect(doc.files).toEqual([]);
    expect(doc.songs[0]).toMatchObject({ id: "s1", fileId: null, tracks: [] });
  });

  it("liest eine Sicherung im Format der bisherigen App (Version 1)", async () => {
    const old = {
      app: "OpenFret",
      version: 1,
      date: "2026-01-02T03:04:05.000Z",
      settings: { theme: "light", lastBackup: 7 },
      songs: [{ id: "x", title: "Alt", updatedAt: 1 }],
      files: [
        { id: "f", name: "n.mp3", type: "audio/mpeg", size: 2, data: "AQI=" },
      ],
    };
    expect(await storage.importBackup(new Blob([JSON.stringify(old)]))).toEqual(
      { songs: 1, files: 1 },
    );
    expect(storage.settings.get()).toMatchObject({
      theme: "light",
      lastBackup: 7,
    });
  });

  describe("Prüfung vor dem Schreiben", () => {
    const bad: [string, unknown][] = [
      ["keine OpenFret-Sicherung", { app: "Anderes", songs: [] }],
      [
        "Song ohne Kennung",
        { app: "OpenFret", version: 1, songs: [{ title: "x" }], files: [] },
      ],
      [
        "Datei ohne Daten",
        { app: "OpenFret", version: 1, songs: [], files: [{ id: "f" }] },
      ],
      [
        "Songs kein Array",
        { app: "OpenFret", version: 1, songs: {}, files: [] },
      ],
      [
        "Einstellungen kein Objekt",
        { app: "OpenFret", version: 1, songs: [], files: [], settings: 3 },
      ],
      ["neuere Version", { app: "OpenFret", version: 2, songs: [], files: [] }],
      [
        "ungültiges Base64",
        {
          app: "OpenFret",
          version: 1,
          songs: [{ id: "neu" }],
          files: [{ id: "f", data: "%%%" }],
        },
      ],
    ];
    it.each(bad)("%s: Fehler und kein Schreibzugriff", async (_label, doc) => {
      await storage.songs.put({ id: "vorhanden", title: "bleibt" });
      await expect(
        storage.importBackup(new Blob([JSON.stringify(doc)])),
      ).rejects.toThrow();
      expect((await storage.songs.all()).map((s) => s.id)).toEqual([
        "vorhanden",
      ]);
      expect(await storage.files.count()).toBe(0);
    });
    it("kein JSON", async () => {
      await expect(storage.importBackup(new Blob(["{kaputt"]))).rejects.toThrow(
        "keine OpenFret-Sicherung",
      );
      expect(() => parseBackup("")).toThrow("keine OpenFret-Sicherung");
    });
  });
});

describe("Nutzung und Dauerhaftigkeit", () => {
  it("persist und usage ohne StorageManager sind harmlos", async () => {
    storage.persist();
    expect(await storage.usage()).toBeNull();
  });
  it("persist ruft den Browser, usage liefert die Schätzung, Fehler ergeben null", async () => {
    let called = 0;
    const s = createStorage({
      indexedDB: idb,
      localStorage: local,
      storageManager: {
        persist: async () => {
          called++;
          return true;
        },
        estimate: async () => ({ usage: 1, quota: 2 }),
      },
    });
    s.persist();
    expect(called).toBe(1);
    expect(await s.usage()).toEqual({ usage: 1, quota: 2 });
    const t = createStorage({
      indexedDB: idb,
      localStorage: local,
      storageManager: {
        persist: async () => true,
        estimate: async () => {
          throw new Error("x");
        },
      },
    });
    expect(await t.usage()).toBeNull();
  });
});
