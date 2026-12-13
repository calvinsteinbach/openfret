import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  pal,
  paintOverview,
  paintZoom,
  resetOverview,
  type WaveView,
} from "../../src/ui/waveform";
import {
  fakeCanvas,
  fakeContext,
  type CanvasLog,
} from "../helpers/fake-canvas";

type Entry = {
  canvas?: { width: number; height: number };
  log?: unknown[];
  cache?: unknown[];
};
const golden = JSON.parse(
  readFileSync("tests/golden/waveform.json", "utf8"),
) as Record<string, Entry>;

const peaks = new Float32Array(3000).map(
  (_, i) => Math.abs(Math.sin(i / 37)) * (i % 200 < 60 ? 1 : 0.4),
);
const gridLines = (a: number, b: number): { t: number; bar: boolean }[] => {
  const out = [];
  for (let t = Math.ceil(a * 2) / 2; t < b; t += 0.5)
    out.push({ t, bar: Math.round(t * 2) % 4 === 0 });
  return out;
};
const view = (extra: Partial<WaveView> = {}): WaveView => ({
  t: 12.3,
  A: 10,
  B: 14.5,
  peaks,
  zoom: 6,
  dur: 30,
  cues: [5, null, 12, 40],
  gridLines,
  ...extra,
});
const styles: Record<string, string> = {
  "--dkc": "#ff9f0a",
  "--dkw": "#5ac8fa",
  "--dk1": "#ff453a",
  "--dk2": "",
  "--dk3": "#0a84ff",
  "--dk4": "",
};
let overviewCacheLog: CanvasLog = [];

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g["window"] = { devicePixelRatio: 2 };
  g["getComputedStyle"] = () => ({
    getPropertyValue: (n: string) => styles[n] ?? "",
  });
  g["document"] = {
    documentElement: { dataset: { accent: "ozean" } },
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => fakeContext(overviewCacheLog),
    }),
  };
});

/** Zeichnet in eine aufzeichnende Fläche, die der Ansicht per Suche "#id" untergeschoben wird. */
function paint(
  fn: (deck: ParentNode) => void,
  id: string,
  w: number,
  h: number,
  width = 0,
): Entry {
  const log: CanvasLog = [];
  const cv = fakeCanvas(log, w, h, width);
  fn({
    querySelector: (s: string) => (s === id ? cv : null),
  } as unknown as ParentNode);
  return { canvas: { width: cv.width, height: cv.height }, log };
}
const same = (name: string, got: Entry): void => {
  const want = golden[name];
  if (want?.canvas) expect(got.canvas).toEqual(want.canvas);
  // fillText bekommt in TypeScript die Ziffer als Text, im früheren Code als Zahl: auf dem Canvas dasselbe
  const text = (log: unknown[] | undefined): unknown =>
    (JSON.parse(JSON.stringify(log)) as unknown[][]).map((e) =>
      e[0] === "fillText" ? ["fillText", String(e[1]), ...e.slice(2)] : e,
    );
  expect(text(got.log)).toEqual(text(want?.log));
};

describe("Wellenform entspricht den Zeichenaufrufen des früheren Codes", () => {
  it("Zoom mit Schleife, Marken und Raster", () => {
    same(
      "zoom",
      paint((d) => paintZoom(d, view()), "#wz", 320, 90),
    );
  });
  it("Zoom ohne Marken und ohne Spitzenwerte", () => {
    same(
      "zoom ohne Marken",
      paint(
        (d) =>
          paintZoom(
            d,
            view({
              A: null,
              B: null,
              cues: [null, null, null, null],
              peaks: null,
            }),
          ),
        "#wz",
        300,
        80,
        600,
      ),
    );
  });
  it("Zoom mit nur einem Schleifenanfang", () => {
    same(
      "zoom nur A",
      paint((d) => paintZoom(d, view({ B: null })), "#wz", 200, 60),
    );
  });
  it("Übersicht baut ihr Bild einmal und zeichnet danach nur Linien", () => {
    resetOverview();
    overviewCacheLog = [];
    same(
      "übersicht",
      paint((d) => paintOverview(d, view()), "#wo", 280, 50),
    );
    expect(JSON.parse(JSON.stringify(overviewCacheLog))).toEqual(
      golden["übersicht-cache"]?.cache,
    );
    overviewCacheLog = [];
    same(
      "übersicht zweites Bild",
      paint((d) => paintOverview(d, view()), "#wo", 280, 50, 560),
    );
    expect(overviewCacheLog).toEqual([]);
  });
  it("Farben kommen aus den CSS-Variablen, fehlende aus dem Standard", () => {
    expect(pal()).toEqual(golden["pal"]);
  });
  it("ohne Zeichenfläche passiert nichts", () => {
    expect(() =>
      paintZoom({ querySelector: () => null } as unknown as ParentNode, view()),
    ).not.toThrow();
  });
});
