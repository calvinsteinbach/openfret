import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import type { StoredSong } from "../../src/core/types/storage";
import {
  PD_SONGS,
  createLibrary,
  type LibrarySong,
} from "../../src/features/songbook";

const g = JSON.parse(
  readFileSync("tests/golden/library.json", "utf8"),
) as Record<string, unknown> & {
  start: unknown[];
  mit: unknown[];
  saves: unknown[];
};
const db = new Map<string, StoredSong>();
let puts: StoredSong[] = [];
const make = () =>
  createLibrary({
    builtin: PD_SONGS,
    loadChords: async () => ({ guitar: { x: 1 } }),
    songs: {
      all: async () => [...db.values()],
      get: async (id) => db.get(id),
      put: async (s) => {
        puts.push(JSON.parse(JSON.stringify(s)) as StoredSong);
        db.set(s.id, s);
      },
    },
  });
const summary = (l: LibrarySong[]): unknown =>
  JSON.parse(
    JSON.stringify(
      l.map((s) => [
        s.id,
        s.title,
        s.artist,
        s["hasTab"],
        s.kind,
        !!s.builtin,
        s.deleted ?? null,
      ]),
    ),
  );
const second = PD_SONGS[1]?.id ?? "";
const first = PD_SONGS[0]?.id ?? "";

beforeEach(() => {
  db.clear();
  puts = [];
});

describe("Bibliothek entspricht dem früheren Verhalten", () => {
  it("nur Startsongs", async () => {
    expect(PD_SONGS.length).toBe(g["count"]);
    expect(summary(await make().library())).toEqual(g.start);
  });
  it("eigene Songs, gelöschte, umbenannte und überschriebene Startsongs", async () => {
    db.set("eigen1", {
      id: "eigen1",
      kind: "chordpro",
      text: "{title: Eigenes}\n{artist: Ich}\n[C]a",
      createdAt: 1,
    });
    db.set("eigen2", {
      id: "eigen2",
      kind: "pdf",
      fileId: "f1",
      title: "",
      createdAt: 2,
    });
    db.set("eigen3", {
      id: "eigen3",
      kind: "chordpro",
      text: "x\n{start_of_tab}\nE|-0-|\n{end_of_tab}",
      deleted: true,
    });
    db.set(first, { id: first, deleted: true });
    db.set(second, { id: second, title: "Umbenannt", favourite: true });
    const lib = make();
    expect(summary(await lib.library())).toEqual(g.mit);
    expect(await lib.getSong(second)).toEqual(g["get1"]);
    expect(await lib.getSong("eigen2")).toEqual(g["get2"]);
    expect(await lib.getSong("gibtsnicht")).toBeNull();
    // Speichern: nur Abweichungen vom Startsong werden geschrieben
    puts = [];
    const base = { ...(await lib.getSong(second)) } as LibrarySong;
    await lib.saveSong({ ...base });
    await lib.saveSong({ ...base, title: "Neuer Titel", artist: "Wer" });
    await lib.saveSong({ ...base, text: base.text + "\n[G]mehr" });
    await lib.saveSong({
      id: "neu",
      kind: "chordpro",
      text: "{title: N}\n[C]a",
      title: "N",
      hasTab: false,
    });
    const norm = puts.map((p) => ({
      ...p,
      createdAt: p.createdAt ? "T" : p.createdAt,
    }));
    expect(norm).toEqual(g.saves);
  });
  it("Akkorddatenbank wird geladen", async () => {
    const lib = make();
    await lib.chordDbReady;
    expect(lib.chordDb()).toEqual(g["chordDb"]);
  });
});
