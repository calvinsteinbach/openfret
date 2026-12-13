import { describe, expect, it } from "vitest";
import { parseSong } from "../../src/music";
import {
  chordLineHtml,
  songKeyRoot,
  songLinesHtml,
  songMetaLine,
} from "../../src/features/songbook";

const same = (t: string): string => t;

describe("Song-Darstellung", () => {
  it("Akkordzeile hält die Spalten und erkennt Akkorde, ändert aber keine Wörter", () => {
    expect(chordLineHtml("C     G7   x", (t) => t.toUpperCase())).toBe(
      '<span data-c="C">C</span>     <span data-c="G7">G7</span>   x',
    );
    expect(chordLineHtml("(Am)  F*", (t) => "<" + t + ">")).toContain(
      "&lt;Am&gt;",
    );
  });
  it("transponierte Namen verschieben die folgenden Akkorde nicht", () => {
    const html = chordLineHtml("C   G", (t) => (t === "C" ? "Cis" : t));
    expect(html).toBe('<span data-c="C">Cis</span> <span data-c="G">G</span>');
  });
  it("Abschnitte, Refrain, Tabs, Kommentare und leere Zeilen", () => {
    const p = parseSong(
      "{start_of_chorus}\n[C]Hallo [G]Welt\n{end_of_chorus}\n{comment: Hinweis}\n\n{start_of_tab}\ne|--0--|\nB|--1--|\n{end_of_tab}",
    );
    const h = songLinesHtml(p.lines, same);
    expect(h).toContain('<div class="chorus">');
    expect(h).toContain('<div class="cm">Hinweis</div>');
    expect(h).toContain('<div class="ln"></div>');
    expect(h).toContain('<pre class="tab">e|--0--|\nB|--1--|</pre>');
    expect((h.match(/<div class="chorus">/g) ?? []).length).toBe(1);
    expect(h.match(/<\/div>/g)?.length).toBeGreaterThan(3);
  });
  it("Text wird maskiert", () => {
    const h = songLinesHtml(parseSong("<b>fett</b> & so").lines, same);
    expect(h).not.toContain("<b>fett");
    expect(h).toContain("&lt;b&gt;");
  });
  it("leerer Song zeigt den Hinweis", () => {
    expect(songLinesHtml(parseSong("").lines, same)).toContain(
      "Noch kein Text",
    );
  });
  it("Kopfzeile: Tonart, Capo, Takt, Tempo", () => {
    const p = parseSong("{key: G}\n{time: 3/4}\n{tempo: 90}\n[G]a");
    expect(
      songMetaLine(
        p,
        ["G"],
        2,
        (k) => k,
        () => "F",
      ),
    ).toBe(
      '<div class="meta">Tonart G · Capo 2, gegriffen wie F · 3/4-Takt · 90 BPM</div>',
    );
    expect(songMetaLine(parseSong("nur Text"), [], 0, (k) => k, same)).toBe("");
  });
  it("Wurzelton der Tonart: Moll zählt als paralleles Dur, sonst erster Akkord, sonst C", () => {
    expect(songKeyRoot(parseSong("{key: Am}\n[Am]a"), ["Am"])).toBe(0 + 9 + 3);
    expect(songKeyRoot(parseSong("{key: G}"), [])).toBe(7);
    expect(songKeyRoot(parseSong("[Em]a"), ["Em"])).toBe(4 + 3);
    expect(songKeyRoot(parseSong("nur Text"), [])).toBe(0);
  });
});
