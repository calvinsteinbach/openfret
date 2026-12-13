import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  chordMidis,
  chordSvg,
  type ChordPosition,
  type DiagramOptions,
} from "../../src/features/chords";

interface Golden {
  cases: [ChordPosition, number, DiagramOptions][];
  svgs: string[];
  midis: number[][];
}
const g = JSON.parse(
  readFileSync("tests/golden/diagram.json", "utf8"),
) as Golden;

describe("Griffbild", () => {
  it.each(g.cases.map((c, i) => [i, c] as const))(
    "Fall %i entspricht dem früheren SVG",
    (i, [pos, strings, opts]) => {
      expect(chordSvg(pos, strings, opts)).toBe(g.svgs[i]);
    },
  );
  it("Töne eines Griffs, nicht gespielte Saiten fehlen, Lage verschiebt", () => {
    const e = [40, 45, 50, 55, 59, 64];
    expect(chordMidis([[-1, 3, 2, 0, 1, 0], [], 1], e)).toEqual(g.midis[0]);
    expect(chordMidis([[1, 3, 3, 2, 1, 1], [], 3], e)).toEqual(g.midis[1]);
    expect(chordMidis([[0, 0, 0, 3], [], 1], [67, 60, 64, 69])).toEqual(
      g.midis[2],
    );
  });
});
