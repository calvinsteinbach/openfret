import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  analyzeSpectrum,
  pushHistory,
  smoothMidi,
  smoothStrings,
  type StringState,
} from "../../src/audio/dsp/polyphonic";

const SR = 48000;
const FFT = 32768;
const BINS = FFT / 2;
const HZ = SR / FFT;
const STR = [82.41, 110, 146.83, 196, 246.94, 329.63];

interface Partial {
  f: number;
  cents?: number;
  level?: number;
  harm?: number[];
}
/** Synthetisches Pegelspektrum: Rauschboden und je Saite Spitzen bei den Obertönen. Gleich wie beim Erzeugen der Referenz. */
function spectrum(strings: Partial[]): Float32Array {
  let s = 3;
  const rnd = (): number => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const db = new Float32Array(BINS);
  for (let i = 0; i < BINS; i++) db[i] = -105 + rnd() * 6;
  for (const { f, cents = 0, level = -40, harm = [0, -8, -14, -20] } of strings)
    harm.forEach((h, k) => {
      const fk = f * (k + 1) * 2 ** (cents / 1200);
      const c = fk / HZ;
      const i0 = Math.round(c);
      for (let d = -3; d <= 3; d++) {
        const p = level + h - 18 * Math.abs(d + (i0 - c)) ** 1.2;
        const i = i0 + d;
        if (i > 0 && i < BINS) db[i] = Math.max(db[i] ?? -200, p);
      }
    });
  return db;
}
const scenes: Record<string, Partial[]> = {
  "alle gestimmt": STR.map((f) => ({ f })),
  "E2 hoch 15": [{ f: STR[0] ?? 0, cents: 15 }],
  "A2 tief 30 und D3 hoch 5": [
    { f: STR[1] ?? 0, cents: -30 },
    { f: STR[2] ?? 0, cents: 5 },
  ],
  Stille: [],
  "nur Oberton": [{ f: STR[3] ?? 0, level: -70, harm: [-30, 0, -4] }],
  leise: [{ f: STR[4] ?? 0, level: -85 }],
};
interface Golden {
  names: string[];
  frames: { scene: string; ms: number; state: StringState[] }[];
}
const golden = JSON.parse(
  readFileSync("tests/golden/polyphonic.json", "utf8"),
) as Golden;

describe("Polyphones Stimmgerät", () => {
  it("liefert über eine Folge von Messungen dieselben Zustände wie der frühere Code", () => {
    let state: StringState[] = [];
    for (const frame of golden.frames) {
      const readings = analyzeSpectrum(
        spectrum(scenes[frame.scene] ?? []),
        SR,
        FFT,
        STR,
      );
      state = smoothStrings(state, readings, frame.ms);
      expect(state, `${frame.scene} @${frame.ms}`).toEqual(frame.state);
    }
  });
  it("misst Abweichungen in Cent", () => {
    const r = analyzeSpectrum(
      spectrum([{ f: STR[0] ?? 0, cents: 15 }]),
      SR,
      FFT,
      STR,
    );
    expect(r[0]?.active).toBe(true);
    expect(r[0]?.cents ?? 0).toBeGreaterThan(12);
    expect(r[0]?.cents ?? 0).toBeLessThan(18);
    expect(r.slice(1).every((x) => !x.active)).toBe(true);
  });
  it("Stille: keine Saite aktiv", () => {
    expect(
      analyzeSpectrum(spectrum([]), SR, FFT, STR).some((x) => x.active),
    ).toBe(false);
  });
  it("Saite bleibt 1,5 Sekunden aktiv und läuft dann aus", () => {
    const on = smoothStrings(
      [],
      analyzeSpectrum(spectrum([{ f: STR[1] ?? 0 }]), SR, FFT, STR),
      1000,
    );
    const quiet = analyzeSpectrum(spectrum([]), SR, FFT, STR);
    expect(smoothStrings(on, quiet, 2400)[1]?.live).toBe(true);
    expect(smoothStrings(on, quiet, 2501)[1]?.live).toBe(false);
  });
});

describe("Chromatisches Stimmgerät: Glättung", () => {
  it("braucht mindestens drei zusammenpassende Werte", () => {
    expect(smoothMidi([45])).toBeNull();
    expect(smoothMidi([45, 45.1])).toBeNull();
    expect(smoothMidi([45, 45.1, 44.9])).toBeCloseTo(45, 5);
  });
  it("verwirft Ausreißer wie einen Oktavsprung", () => {
    expect(smoothMidi([45, 45.1, 57, 44.9, 45])).toBeCloseTo(45, 1);
  });
  it("behält höchstens sieben Werte", () => {
    let h: number[] = [];
    for (let i = 0; i < 10; i++) h = pushHistory(h, i);
    expect(h).toEqual([3, 4, 5, 6, 7, 8, 9]);
  });
});
