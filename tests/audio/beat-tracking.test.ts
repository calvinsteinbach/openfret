import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyseBeats } from "../../src/audio/dsp/beat-tracking";

const SR = 22050;
interface Case {
  bpm: number;
  off?: number;
  sec?: number;
  jitter?: number;
  seed?: number;
  accent?: number;
}
/** Synthetischer Klicktrack mit Betonung auf der Eins (gleich wie beim Erzeugen der Referenz, keine Aufnahmen). */
function click({
  bpm,
  off = 0.2,
  sec = 24,
  jitter = 0,
  seed = 7,
  accent = 4,
}: Case): Float32Array {
  let s = seed;
  const rnd = (): number =>
    ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  const x = new Float32Array(SR * sec);
  const period = 60 / bpm;
  for (let k = 0; ; k++) {
    const t = off + k * period + jitter * rnd();
    if (t > sec - 0.2) break;
    const i0 = Math.round(t * SR);
    const strong = k % accent === 0;
    for (let j = 0; j < 2200 && i0 + j < x.length; j++) {
      const e = Math.exp(-j / 260);
      x[i0 + j] =
        (x[i0 + j] ?? 0) +
        e *
          (strong ? 0.8 : 0.45) *
          (Math.sin((2 * Math.PI * 1500 * j) / SR) * 0.6 + rnd() * 0.4) +
        (strong
          ? 0.6 * Math.exp(-j / 900) * Math.sin((2 * Math.PI * 70 * j) / SR)
          : 0);
    }
  }
  return x;
}
interface Golden {
  cases: Record<string, Case>;
  results: Record<string, unknown>;
}
const golden = JSON.parse(
  readFileSync("tests/golden/beat-tracking.json", "utf8"),
) as Golden;

describe("Beat-Erkennung gegen die Referenz des früheren Codes", () => {
  it.each(Object.entries(golden.cases))("%s", (name, c) => {
    expect(analyseBeats(click(c), SR)).toEqual(golden.results[name]);
  });
  it("zu kurzes Signal", () => {
    expect(analyseBeats(new Float32Array(SR * 2), SR)).toEqual(
      golden.results["kurz"],
    );
  });
  it("Stille liefert wie bisher ein Ergebnis ohne Sicherheit (conf 0)", () => {
    expect(analyseBeats(new Float32Array(SR * 20), SR)).toEqual(
      golden.results["Stille"],
    );
  });
});

describe("Genauigkeit", () => {
  it.each([[100], [128], [80], [160]])(
    "%i BPM auf unter 0,1 BPM, Eins auf unter 15 ms",
    (bpm) => {
      const r = analyseBeats(click({ bpm, off: 0.2 }), SR);
      if ("error" in r) throw new Error(r.error);
      expect(Math.abs(r.bpm - bpm)).toBeLessThan(0.1);
      const bar = 240 / bpm;
      const d = Math.abs(((r.off - 0.2 + bar * 1.5) % bar) - bar / 2);
      expect(d).toBeLessThan(0.015);
    },
  );
});
