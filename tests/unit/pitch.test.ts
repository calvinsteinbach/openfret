import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  analyzePitch,
  createPitchAnalyzer,
  mpm,
} from "../../src/audio/dsp/pitch";

const SR = 44100;
const N = 8192;

interface ToneOptions {
  harm?: number[];
  noise?: number;
  amp?: number;
}
/** Dasselbe synthetische Signal wie tests/golden/make-pitch.mjs (festes Rauschen, keine Aufnahmen). */
function tone(
  f: number,
  { harm = [1, 0.5, 0.33, 0.25, 0.2], noise = 0, amp = 0.3 }: ToneOptions = {},
): Float32Array {
  let s = 1;
  const rnd = (): number =>
    ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  const x = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let v = 0;
    harm.forEach((a, k) => {
      v += a * Math.sin((2 * Math.PI * f * (k + 1) * i) / SR);
    });
    x[i] = amp * v + noise * rnd();
  }
  return x;
}

const signals: Record<string, Float32Array> = {
  "E2 82.41": tone(82.41),
  "A2 110": tone(110),
  "D3 146.83": tone(146.83),
  "G3 196": tone(196),
  "B3 246.94": tone(246.94),
  "E4 329.63": tone(329.63),
  "A4 440 Sinus": tone(440, { harm: [1] }),
  "E2 schwacher Grundton": tone(82.41, { harm: [0.05, 1, 0.8, 0.5] }),
  "A2 verstimmt +20 Cent": tone(110 * 2 ** (20 / 1200)),
  "B1 61.74": tone(61.74),
  Rauschen: tone(110, { harm: [0], noise: 0.3 }),
  leise: tone(110, { amp: 0.0005 }),
  "E2 mit Rauschen": tone(82.41, { noise: 0.05 }),
  "C6 1046": tone(1046.5, { harm: [1, 0.3] }),
};
interface Golden {
  name: string;
  a: { f: number; clarity: number; rms: number };
  b: { f: number; clarity: number; rms: number };
  m: { f: number; clarity: number } | null;
}
const golden = JSON.parse(
  readFileSync("tests/golden/pitch.json", "utf8"),
) as Golden[];

describe("Tonhöhe gegen die Referenz des früheren Codes", () => {
  it.each(golden.map((g) => [g.name, g] as const))("%s", (name, g) => {
    const x = signals[name];
    if (!x) throw new Error("Signal fehlt: " + name);
    expect(analyzePitch(x, SR)).toEqual(g.a);
    expect(
      analyzePitch(x, SR, { minF: 30, maxF: 1400, minRms: 0.0015 }),
    ).toEqual(g.b);
    expect(mpm(x, SR)).toEqual(g.m);
  });
});

describe("Genauigkeit", () => {
  it.each([
    ["E2", 82.41],
    ["A2", 110],
    ["D3", 146.83],
    ["G3", 196],
    ["B3", 246.94],
    ["E4", 329.63],
  ] as const)("%s auf unter 0,5 Cent", (_n, f) => {
    const r = analyzePitch(tone(f), SR);
    expect(Math.abs(1200 * Math.log2(r.f / f))).toBeLessThan(0.5);
  });
  it("erkennt eine um 20 Cent verstimmte Saite", () => {
    const r = analyzePitch(tone(110 * 2 ** (20 / 1200)), SR);
    expect(1200 * Math.log2(r.f / 110)).toBeCloseTo(20, 0);
  });
  it("Stille, zu leises und rauschendes Signal ergeben f = 0", () => {
    expect(analyzePitch(new Float32Array(N), SR).f).toBe(0);
    expect(analyzePitch(tone(110, { amp: 0.0005 }), SR).f).toBe(0);
    expect(analyzePitch(tone(110, { harm: [0], noise: 0.3 }), SR).f).toBe(0);
  });
  it("zwei Analysatoren stören sich nicht, auch bei wechselnder Länge", () => {
    const a = createPitchAnalyzer();
    const b = createPitchAnalyzer();
    const short = tone(196).subarray(0, 4096);
    expect(a.analyzePitch(short, SR).f).toBeGreaterThan(190);
    expect(b.analyzePitch(tone(110), SR).f).toBeCloseTo(110, 1);
    expect(a.analyzePitch(tone(110), SR).f).toBeCloseTo(110, 1);
  });
});
