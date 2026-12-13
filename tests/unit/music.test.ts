import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as M from "../../src/music";
import { PD_SONGS } from "../../src/features/songbook/builtin-songs";

/** Referenz aus dem früheren public/music.js (tools/make_golden_music.mjs). */
interface Golden {
  chords: Record<
    string,
    {
      isChord: boolean;
      de: unknown;
      int: unknown;
      root: unknown;
      rootDe: unknown;
    }
  >;
  transpose: Record<string, string>;
  names: Record<string, string>;
  flat: Record<string, boolean>;
  midi: Record<string, { f: number; n: string; n2: string }> & {
    freq: [number, number][];
  };
  lines: Record<string, { chord: boolean; tab: boolean }>;
  lookup: Record<string, unknown>;
  suffix: Record<string, string>;
  songs: Record<string, { p: unknown; c: string[] }>;
  songInputs: string[];
  parseNull: unknown[];
}
const golden = JSON.parse(
  readFileSync("tests/golden/music.json", "utf8"),
) as Golden;
const db = JSON.parse(readFileSync("public/chords.json", "utf8")) as M.ChordDb;
/** Wie die Referenz: JSON entfernt undefined, damit beide Seiten gleich verglichen werden. */
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

describe("Akkorde", () => {
  it.each(Object.entries(golden.chords))("%s", (token, g) => {
    expect(M.isChord(token)).toBe(g.isChord);
    expect(plain(M.parseChord(token, true))).toEqual(g.de);
    expect(plain(M.parseChord(token, false))).toEqual(g.int);
    expect(plain(M.parseRoot(token, false))).toEqual(g.root);
    expect(plain(M.parseRoot(token, true))).toEqual(g.rootDe);
  });
  it("Transponieren: alle Referenzfälle", () => {
    for (const [key, expected] of Object.entries(golden.transpose)) {
      const [token, semis, opts] = JSON.parse(key) as [
        string,
        number,
        M.TransposeOptions,
      ];
      expect(M.transposeChord(token, semis, opts), key).toBe(expected);
    }
  });
  it("Notennamen und Vorzeichenwahl", () => {
    for (const [key, expected] of Object.entries(golden.names)) {
      const [pc, opts] = JSON.parse(key) as [number, M.NoteNameOptions];
      expect(M.noteName(pc, opts), key).toBe(expected);
    }
    for (const [pc, expected] of Object.entries(golden.flat))
      expect(M.prefersFlat(+pc)).toBe(expected);
  });
  it("MIDI und Frequenz", () => {
    for (const m of [28, 40, 45.4, 59.5, 60, 69, 81.7]) {
      const g = golden.midi[String(m)];
      expect(M.midiToFreq(m)).toBe(g?.f);
      expect(M.midiName(m)).toBe(g?.n);
      expect(M.midiName(m, { flat: true, german: true })).toBe(g?.n2);
    }
    for (const [f, m] of golden.midi.freq) expect(M.freqToMidi(f)).toBe(m);
  });
  it("Griffsuche in chords.json", () => {
    for (const [key, expected] of Object.entries(golden.lookup)) {
      const [inst, token, german] = JSON.parse(key) as [
        "guitar" | "ukulele",
        string,
        boolean,
      ];
      const r = M.lookupChord(db, inst, token, german);
      expect(plain(r && { key: r.key, n: r.positions.length }), key).toEqual(
        expected,
      );
    }
    for (const [s, label] of Object.entries(golden.suffix))
      expect(M.suffixLabel(s)).toBe(label);
  });
});

describe("Zeilen erkennen", () => {
  it.each(Object.entries(golden.lines))("%j", (line, g) => {
    expect(M.isChordLine(line)).toBe(g.chord);
    expect(M.isTabLine(line)).toBe(g.tab);
  });
});

describe("Songs lesen", () => {
  it("leere Eingaben", () => {
    expect(
      plain([M.parseSong(null), M.parseSong(undefined), M.parseSong("")]),
    ).toEqual(golden.parseNull);
  });
  it("Sonderfälle und Zeilenenden", () => {
    golden.songInputs.forEach((text, i) => {
      const g = golden.songs["extra" + i];
      const p = M.parseSong(text);
      expect(plain(p)).toEqual(g?.p);
      expect(M.songChords(p)).toEqual(g?.c);
    });
  });
  it.each(
    PD_SONGS.map((s: { id: string; text: string }) => [s.id, s.text] as const),
  )("Startsong %s", (id, text) => {
    const p = M.parseSong(text);
    expect(plain(p)).toEqual(golden.songs[id]?.p);
    expect(M.songChords(p)).toEqual(golden.songs[id]?.c);
  });
});
