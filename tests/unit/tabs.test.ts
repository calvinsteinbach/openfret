import { describe, expect, it } from "vitest";
import { TABS, tabsHtml } from "../../src/ui/tabs";

describe("Tab-Leiste", () => {
  it("fünf Tabs in fester Reihenfolge, jeder mit Link, Symbol und Beschriftung", () => {
    expect(TABS.map((t) => t.key)).toEqual([
      "songs",
      "chords",
      "tuner",
      "metronome",
      "more",
    ]);
    const html = tabsHtml();
    expect(
      html.startsWith('<span class="lens glass" aria-hidden="true"></span>'),
    ).toBe(true);
    for (const t of TABS)
      expect(html).toContain(
        `<a href="#/${t.key}" data-t="${t.key}" draggable="false">`,
      );
    expect((html.match(/<a /g) ?? []).length).toBe(5);
    expect(html).toContain("<span>Metronom</span>");
  });
});
