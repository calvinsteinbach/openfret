import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  RATES,
  compactHtml,
  deckHtml,
  gridSheetHtml,
  type CompactModel,
  type DeckModel,
  type GridSheetModel,
} from "../../src/features/player/html";

interface Golden {
  compact: CompactModel[];
  sheet: GridSheetModel[];
  decks: DeckModel[];
  compactOut: string[];
  sheetOut: string[];
  deckOut: string[];
  rates: number[];
}
const g = JSON.parse(
  readFileSync("tests/golden/player-html.json", "utf8"),
) as Golden;

describe("Player-HTML entspricht dem früheren Code", () => {
  it.each(g.compact.map((m, i) => [i, m] as const))("Leiste %i", (i, m) => {
    expect(compactHtml(m)).toBe(g.compactOut[i]);
  });
  it.each(g.sheet.map((m, i) => [i, m] as const))("Grid-Blatt %i", (i, m) => {
    expect(gridSheetHtml(m)).toBe(g.sheetOut[i]);
  });
  it.each(g.decks.map((m, i) => [i, m] as const))("Deck %i", (i, m) => {
    expect(deckHtml(m)).toBe(g.deckOut[i]);
  });
  it("Tempostufen", () => {
    expect([...RATES]).toEqual(g.rates);
  });
  it("maskiert Titel und Namen", () => {
    const html = compactHtml({
      title: "<script>",
      tracks: [{ name: "a.mp3" }],
      idx: 0,
      playing: false,
      loopOn: false,
      rate: 1,
      cur: 0,
      dur: 1,
    });
    expect(html).not.toContain("<script>");
  });
});

describe("Taktwahl im Grid-Blatt", () => {
  const base = g.sheet[1] as GridSheetModel;
  it("erscheint nur, wenn die Taktart angegeben ist", () => {
    expect(gridSheetHtml(base)).not.toContain("data-bpb");
    const h = gridSheetHtml({ ...base, bpb: 3 });
    expect(h).toContain('data-bpb="3" class="on"');
    expect(h).toContain('data-bpb="7"');
    expect(h.match(/data-bpb=/g)?.length).toBe(6);
  });
});
