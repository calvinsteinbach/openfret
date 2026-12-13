import { describe, expect, it } from "vitest";
import {
  filterSongs,
  markRecent,
  readRecent,
  recentSongs,
  sortSongs,
  type LibrarySong,
} from "../../src/features/songbook";

const song = (
  id: string,
  extra: Partial<LibrarySong> & Record<string, unknown> = {},
): LibrarySong => ({ id, title: id, ...extra }) as LibrarySong;
const list = [
  song("Zeta", { createdAt: 5, builtin: true, tags: ["Weihnachten"] }),
  song("alpha", { createdAt: 9, fav: true, artist: "Wer" }),
  song("Äpfel", { createdAt: 7, tracks: ["t1"], hasTab: true }),
  song("Uke", { createdAt: 1, instrument: "ukulele", text: "[C]Sonnenschein" }),
];
const ids = (l: LibrarySong[]): string[] => l.map((s) => s.id);

describe("Songliste sortieren", () => {
  it("alphabetisch nach deutscher Regel (Ä bei A)", () => {
    expect(ids(sortSongs(list, "az", {}))).toEqual([
      "alpha",
      "Äpfel",
      "Uke",
      "Zeta",
    ]);
  });
  it("zuletzt hinzugefügt zuerst", () => {
    expect(ids(sortSongs(list, "new", {}))).toEqual([
      "alpha",
      "Äpfel",
      "Zeta",
      "Uke",
    ]);
  });
  it("zuletzt geöffnet zuerst, Gleichstand alphabetisch", () => {
    expect(ids(sortSongs(list, "recent", { Uke: 50, Zeta: 20 }))).toEqual([
      "Uke",
      "Zeta",
      "alpha",
      "Äpfel",
    ]);
  });
  it("verändert die übergebene Liste nicht", () => {
    const before = ids(list);
    sortSongs(list, "az", {});
    expect(ids(list)).toEqual(before);
  });
});

describe("Songliste filtern", () => {
  it("jeder Filter", () => {
    expect(ids(filterSongs(list, "all", ""))).toHaveLength(4);
    expect(ids(filterSongs(list, "fav", ""))).toEqual(["alpha"]);
    expect(ids(filterSongs(list, "own", ""))).toEqual([
      "alpha",
      "Äpfel",
      "Uke",
    ]);
    expect(ids(filterSongs(list, "pd", ""))).toEqual(["Zeta"]);
    expect(ids(filterSongs(list, "tab", ""))).toEqual(["Äpfel"]);
    expect(ids(filterSongs(list, "track", ""))).toEqual(["Äpfel"]);
    expect(ids(filterSongs(list, "ukulele", ""))).toEqual(["Uke"]);
  });
  it("Suche in Titel, Interpret, Text und Tags, ohne Groß-/Kleinschreibung", () => {
    expect(ids(filterSongs(list, "all", " WER "))).toEqual(["alpha"]);
    expect(ids(filterSongs(list, "all", "sonnen"))).toEqual(["Uke"]);
    expect(ids(filterSongs(list, "all", "weihnacht"))).toEqual(["Zeta"]);
    expect(ids(filterSongs(list, "all", "nichts davon"))).toEqual([]);
  });
  it("Filter und Suche zusammen", () => {
    expect(ids(filterSongs(list, "own", "alpha"))).toEqual(["alpha"]);
    expect(ids(filterSongs(list, "pd", "alpha"))).toEqual([]);
  });
});

describe("Zuletzt geöffnet", () => {
  const memory = (): Storage => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    } as Storage;
  };
  it("merkt sich die Zeit und liefert die neuesten zuerst, höchstens drei", () => {
    const st = memory();
    markRecent(st, "alpha", 10);
    markRecent(st, "Uke", 30);
    markRecent(st, "Zeta", 20);
    markRecent(st, "Äpfel", 5);
    expect(ids(recentSongs(list, readRecent(st)))).toEqual([
      "Uke",
      "Zeta",
      "alpha",
    ]);
  });
  it("behält nur die 40 neuesten", () => {
    const st = memory();
    for (let i = 0; i < 50; i++) markRecent(st, "s" + i, i);
    const r = readRecent(st);
    expect(Object.keys(r)).toHaveLength(40);
    expect(r["s49"]).toBe(49);
    expect(r["s9"]).toBeUndefined();
  });
  it("kaputte Daten ergeben eine leere Liste und blockieren nichts", () => {
    const bad = { getItem: () => "{kaputt", setItem: () => undefined };
    expect(readRecent(bad)).toEqual({});
    expect(() => markRecent(bad, "x", 1)).not.toThrow();
  });
  it("unbekannte Songs in der Liste werden übersprungen", () => {
    expect(ids(recentSongs(list, { gibtsnicht: 99, alpha: 1 }))).toEqual([
      "alpha",
    ]);
  });
});
