import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  analyseWithNetwork,
  type BeatNetwork,
} from "../../src/ai/models/beat-this";
import {
  chunkStarts,
  dedupe,
  pickPeaks,
} from "../../src/ai/models/beat-this/postprocess";
import {
  logMel,
  melFilterbank,
} from "../../src/ai/models/beat-this/preprocess";

const SR = 22050;
/** Synthetischer Klicktrack wie beim Erzeugen der Referenz (tests/golden/beat-this.json): keine Aufnahmen, kein Modell. */
function click(bpm: number, sec: number, off = 0.2): Float32Array {
  let s = 5;
  const rnd = (): number =>
    ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  const x = new Float32Array(SR * sec);
  const period = 60 / bpm;
  for (let k = 0; ; k++) {
    const t = off + k * period;
    if (t > sec - 0.2) break;
    const i0 = Math.round(t * SR);
    for (let j = 0; j < 1800 && i0 + j < x.length; j++)
      x[i0 + j] =
        (x[i0 + j] ?? 0) +
        Math.exp(-j / 250) *
          (k % 4 === 0 ? 0.8 : 0.45) *
          (Math.sin((2 * Math.PI * 1400 * j) / SR) * 0.6 + rnd() * 0.4);
  }
  return x;
}

/** Attrappe des Netzes wie bei der Referenz: Beat-Logit = Energie des Bildes gegen den Durchschnitt. */
function fakeNetwork(counter: { calls: number }): BeatNetwork {
  return {
    async run(d) {
      counter.calls++;
      const T = 1500;
      const M = 128;
      const e = new Float32Array(T);
      let mean = 0;
      for (let t = 0; t < T; t++) {
        let v = 0;
        for (let m = 0; m < M; m++) v += d[t * M + m] ?? 0;
        e[t] = v / M;
        mean += e[t] ?? 0;
      }
      mean /= T;
      const beat = new Float32Array(T);
      const down = new Float32Array(T);
      for (let t = 0; t < T; t++) {
        beat[t] = ((e[t] ?? 0) - mean) * 4;
        down[t] = ((e[t] ?? 0) - mean) * 4 * (t % 200 < 100 ? 1 : -1) - 0.5;
      }
      return { beat, downbeat: down };
    },
  };
}

interface Golden {
  filterbank: { length: number; sum: number; samples: number[] };
  logMel: { frames: number; spect: number[] };
  chunks: [number, number[]][];
  dedupe: [number[], number[]][];
  peaks: [number[], number[]];
  run: Record<
    string,
    {
      bpm: number;
      sec: number;
      result: unknown;
      netCalls: number;
      progress: [string, number][];
    }
  >;
}
const golden = JSON.parse(
  readFileSync("tests/golden/beat-this.json", "utf8"),
) as Golden;

describe("Beat This!: Vor- und Nachbearbeitung gegen den früheren Code", () => {
  it("Mel-Filterbank", () => {
    const fb = melFilterbank();
    expect(fb.length).toBe(golden.filterbank.length);
    expect(fb.reduce((a, b) => a + b, 0)).toBe(golden.filterbank.sum);
    expect([0, 100, 5000, 20000, 40000, 65000].map((i) => fb[i])).toEqual(
      golden.filterbank.samples,
    );
  });
  it("Log-Mel-Spektrogramm einer Sekunde", () => {
    const r = logMel(click(120, 1, 0.1));
    expect(r.frames).toBe(golden.logMel.frames);
    expect(Array.from(r.spect)).toEqual(golden.logMel.spect);
  });
  it.each(golden.chunks)("Abschnitte bei %i Bildern", (frames, expected) => {
    expect(chunkStarts(frames)).toEqual(expected);
  });
  it.each(golden.dedupe)("dedupe %j", (input, expected) => {
    expect(dedupe(input)).toEqual(expected);
  });
  it("Spitzen der Logits", () => {
    expect(pickPeaks(Float32Array.from(golden.peaks[0]))).toEqual(
      golden.peaks[1],
    );
  });
});

describe("Beat This!: ganzer Ablauf mit Netz-Attrappe", () => {
  it.each(Object.entries(golden.run))("%s", async (_name, g) => {
    const counter = { calls: 0 };
    const progress: [string, number][] = [];
    const r = await analyseWithNetwork(
      click(g.bpm, g.sec),
      async () => fakeNetwork(counter),
      (stage, p) => progress.push([stage, +p.toFixed(6)]),
    );
    expect(r).toEqual(g.result);
    expect(counter.calls).toBe(g.netCalls);
    expect(progress).toEqual(g.progress);
  });
  it("bricht ab, wenn das Signal ausgelöst wird", async () => {
    const ctl = new AbortController();
    const counter = { calls: 0 };
    const network: BeatNetwork = {
      run: async (...a) => {
        ctl.abort();
        return fakeNetwork(counter).run(...a);
      },
    };
    await expect(
      analyseWithNetwork(
        click(100, 40),
        async () => network,
        undefined,
        ctl.signal,
      ),
    ).rejects.toThrow("abgebrochen");
    expect(counter.calls).toBe(1);
  });
});
