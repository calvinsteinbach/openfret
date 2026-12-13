import { describe, expect, it } from "vitest";
import { createBackupService } from "../../src/storage/backup/backup";
import type { StoredFile, StoredSong } from "../../src/core/types/storage";

/** Einfache Speicher im Arbeitsspeicher; put kann auf Wunsch beim n-ten Schreiben scheitern. */
function setup(failSongPutAt = Infinity) {
  const songMap = new Map<string, StoredSong>();
  const fileMap = new Map<string, StoredFile>();
  let settingsNow: Record<string, unknown> = { theme: "dark" };
  let songPuts = 0;
  const songs = {
    all: () => Promise.resolve([...songMap.values()]),
    get: (id: string) => Promise.resolve(songMap.get(id)),
    put: (s: StoredSong) => {
      if (++songPuts === failSongPutAt)
        return Promise.reject(new Error("Speicher voll"));
      songMap.set(s.id, s);
      return Promise.resolve(s.id);
    },
    del: (id: string) => {
      songMap.delete(id);
      return Promise.resolve();
    },
    clear: () => Promise.resolve(),
  };
  const files = {
    all: () => Promise.resolve([...fileMap.values()]),
    count: () => Promise.resolve(fileMap.size),
    get: (id: string) => Promise.resolve(fileMap.get(id)),
    put: (f: StoredFile) => {
      fileMap.set(f.id, f);
      return Promise.resolve(f.id);
    },
    del: (id: string) => {
      fileMap.delete(id);
      return Promise.resolve();
    },
    clear: () => Promise.resolve(),
  };
  const settings = {
    get: () => ({ ...settingsNow }),
    set: (patch: Record<string, unknown>) => {
      settingsNow = { ...settingsNow, ...patch };
      return settingsNow;
    },
    reset: () => {
      settingsNow = {};
    },
  };
  const svc = createBackupService({
    songs: songs as never,
    files: files as never,
    settings: settings as never,
  });
  return { svc, songMap, fileMap, settings, setFail: () => undefined };
}

const doc = (
  songs: unknown[],
  files: unknown[] = [],
  settings?: unknown,
): Blob =>
  new Blob([
    JSON.stringify({ app: "OpenFret", version: 1, songs, files, settings }),
  ]);

describe("Sicherung einspielen ist alles oder nichts", () => {
  it("nimmt bei einem Fehler mitten im Schreiben alles zurück", async () => {
    const t = setup(3); // das dritte Song-Schreiben scheitert
    t.songMap.set("alt", { id: "alt", title: "Vorher" } as StoredSong);
    t.fileMap.set("f-alt", { id: "f-alt", name: "alt.wav" } as StoredFile);
    await expect(
      t.svc.importBackup(
        doc(
          [
            { id: "alt", title: "Überschrieben" },
            { id: "neu1", title: "Neu 1" },
            { id: "neu2", title: "Neu 2" },
          ],
          [
            {
              id: "f-neu",
              name: "neu.wav",
              type: "audio/wav",
              size: 1,
              data: "AA==",
            },
          ],
          { theme: "light", extra: 1 },
        ),
      ),
    ).rejects.toThrow(/Speicher voll.*unverändert/);
    expect([...t.songMap.keys()]).toEqual(["alt"]);
    expect(t.songMap.get("alt")?.title).toBe("Vorher");
    expect([...t.fileMap.keys()]).toEqual(["f-alt"]);
    expect(t.settings.get()).toEqual({ theme: "dark" });
  });
  it("schreibt bei Erfolg alles", async () => {
    const t = setup();
    const res = await t.svc.importBackup(
      doc(
        [{ id: "a", title: "A" }],
        [{ id: "f", name: "f.wav", type: "audio/wav", size: 1, data: "AA==" }],
        { theme: "light" },
      ),
    );
    expect(res).toEqual({ songs: 1, files: 1 });
    expect(t.songMap.get("a")?.title).toBe("A");
    expect(t.fileMap.has("f")).toBe(true);
    expect(t.settings.get()).toEqual({ theme: "light" });
  });
});
