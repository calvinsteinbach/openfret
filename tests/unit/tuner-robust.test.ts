import { describe, expect, it } from "vitest";
import { fft } from "../../src/core/dsp/fft";
import { analyzePitch } from "../../src/audio/dsp/pitch";
import {
  analyzeKnownString,
  analyzeSpectrum,
} from "../../src/audio/dsp/polyphonic";

const SR = 48000;
const STR = [82.41, 110, 146.83, 196, 246.94, 329.63];

interface Voice {
  f: number;
  cents?: number;
  /** Pegel der Teiltöne 1, 2, 3 … (linear); Gitarre: tiefer Grundton schwach */
  amps?: number[];
  gain?: number;
}
let seed = 7;
const rnd = (): number =>
  ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;

/** Gezupfte Saiten mit Abklingen, dazu Netzbrummen (50 Hz und Obertöne) und Rauschen. */
function signal(
  voices: Voice[],
  n: number,
  { noise = 0.004, hum = 0.01, t0 = 0.05 } = {},
): Float32Array {
  const x = new Float32Array(n);
  for (const v of voices) {
    const f = v.f * 2 ** ((v.cents ?? 0) / 1200);
    const amps = v.amps ?? [0.25, 1, 0.6, 0.4, 0.25, 0.15, 0.1, 0.07];
    for (let i = 0; i < n; i++) {
      const t = i / SR + t0;
      let s = 0;
      amps.forEach((a, k) => {
        s +=
          a *
          Math.exp(-t * (1.2 + 0.7 * k)) *
          Math.sin(2 * Math.PI * f * (k + 1) * t);
      });
      x[i] = (x[i] ?? 0) + (v.gain ?? 0.15) * s;
    }
  }
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    x[i] =
      (x[i] ?? 0) +
      noise * rnd() +
      hum *
        (Math.sin(2 * Math.PI * 50 * t) +
          0.5 * Math.sin(2 * Math.PI * 100 * t) +
          0.3 * Math.sin(2 * Math.PI * 150 * t));
  }
  return x;
}

/** Pegelspektrum in dB wie der AnalyserNode: Blackman-Fenster, 32768 Punkte. */
function dbSpectrum(x: Float32Array, size = 32768): Float32Array {
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  const a0 = 0.42;
  for (let i = 0; i < size; i++) {
    const w =
      a0 -
      0.5 * Math.cos((2 * Math.PI * i) / size) +
      0.08 * Math.cos((4 * Math.PI * i) / size);
    re[i] = (x[i] ?? 0) * w;
  }
  fft(re, im);
  const db = new Float32Array(size / 2);
  for (let i = 0; i < size / 2; i++)
    db[i] = 20 * Math.log10(Math.hypot(re[i] ?? 0, im[i] ?? 0) / size + 1e-9);
  return db;
}

describe("Einzelstimmgerät: robust bei echten Saitenklängen", () => {
  for (const [i, f] of STR.entries()) {
    for (const cents of [-35, -10, 0, 12, 40]) {
      it(`Saite ${i + 1} (${f} Hz) bei ${cents} Cent`, () => {
        const x = signal([{ f, cents }], 16384);
        const r = analyzePitch(x, SR, { minF: 30, maxF: 1400, minRms: 0.001 });
        expect(r.f).toBeGreaterThan(0);
        const err = 1200 * Math.log2(r.f / (f * 2 ** (cents / 1200)));
        expect(Math.abs(err)).toBeLessThan(4);
      });
    }
  }
  it("tiefes E mit fast fehlendem Grundton wird nicht zur Oktave", () => {
    const x = signal(
      [{ f: 82.41, amps: [0.02, 1, 0.7, 0.5, 0.3, 0.2] }],
      16384,
    );
    const r = analyzePitch(x, SR, { minF: 30, maxF: 1400, minRms: 0.001 });
    expect(Math.abs(1200 * Math.log2(r.f / 82.41))).toBeLessThan(6);
  });
  it("ein echtes E3 bleibt E3", () => {
    const x = signal([{ f: 164.81, amps: [1, 0.6, 0.3, 0.2] }], 16384);
    const r = analyzePitch(x, SR, { minF: 30, maxF: 1400, minRms: 0.001 });
    expect(Math.abs(1200 * Math.log2(r.f / 164.81))).toBeLessThan(5);
  });
  it("Stille und reines Rauschen liefern nichts", () => {
    const x = signal([], 16384, { noise: 0.05, hum: 0 });
    expect(analyzePitch(x, SR, { minF: 30, maxF: 1400, minRms: 0.001 }).f).toBe(
      0,
    );
  });
});

describe("Polyphones Stimmgerät: robust bei echten Saitenklängen", () => {
  it("jede einzelne Saite wird gefunden, die anderen bleiben still", () => {
    for (const [i, f] of STR.entries()) {
      for (const cents of [-25, 0, 20]) {
        const r = analyzeSpectrum(
          dbSpectrum(signal([{ f, cents }], 32768)),
          SR,
          32768,
          STR,
        );
        expect(r[i]?.active, `Saite ${i + 1} ${cents}`).toBe(true);
        expect(
          Math.abs((r[i]?.cents ?? 99) - cents),
          `Saite ${i + 1} ${cents}`,
        ).toBeLessThan(6);
        r.forEach((q, j) => {
          if (j !== i)
            expect(
              q.active,
              `Saite ${j + 1} bei ${i + 1} (${cents} Cent)`,
            ).toBe(false);
        });
      }
    }
  });
  it("tiefes E mit schwachem Grundton wird erkannt", () => {
    const r = analyzeSpectrum(
      dbSpectrum(
        signal(
          [{ f: 82.41, cents: 18, amps: [0.04, 1, 0.7, 0.5, 0.3] }],
          32768,
        ),
      ),
      SR,
      32768,
      STR,
    );
    expect(r[0]?.active).toBe(true);
    expect(Math.abs((r[0]?.cents ?? 99) - 18)).toBeLessThan(6);
  });
  it("alle sechs Saiten gleichzeitig, verstimmt", () => {
    const off = [-20, 15, 0, -8, 25, 10];
    const r = analyzeSpectrum(
      dbSpectrum(
        signal(
          STR.map((f, i) => ({ f, cents: off[i] ?? 0, gain: 0.08 })),
          32768,
        ),
      ),
      SR,
      32768,
      STR,
    );
    r.forEach((q, i) => {
      expect(q.active, `Saite ${i + 1}`).toBe(true);
      expect(
        Math.abs((q.cents ?? 99) - (off[i] ?? 0)),
        `Saite ${i + 1}`,
      ).toBeLessThan(7);
    });
  });
  it("Stille: keine Saite aktiv", () => {
    const r = analyzeSpectrum(dbSpectrum(signal([], 32768)), SR, 32768, STR);
    expect(r.map((q) => q.active)).toEqual(STR.map(() => false));
  });
});

describe("Einzelton über bekannte Saiten", () => {
  it("findet jede Saite, auch mit fast fehlendem Grundton und Brummen", () => {
    for (const [i, f] of STR.entries())
      for (const cents of [-30, 0, 25]) {
        const amps = i === 0 ? [0.02, 1, 0.7, 0.5, 0.3, 0.2] : undefined;
        const x = signal([amps ? { f, cents, amps } : { f, cents }], 16384);
        const r = analyzeKnownString(x, SR, STR, fft);
        expect(r, `Saite ${i + 1}`).not.toBeNull();
        expect(r?.string).toBe(i);
        expect(
          Math.abs(1200 * Math.log2((r?.f ?? 1) / (f * 2 ** (cents / 1200)))),
        ).toBeLessThan(5);
      }
  });
  it("Stille liefert nichts", () => {
    expect(analyzeKnownString(signal([], 16384), SR, STR, fft)).toBeNull();
  });
});
