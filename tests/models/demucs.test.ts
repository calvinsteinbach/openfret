import { describe, expect, it } from "vitest";
import {
  BINS,
  FRAMES,
  SEGMENT,
  STEM_MODELS,
  STEM_NAMES,
} from "../../src/ai/models/demucs/catalog";
import {
  STRIDE,
  segmentStarts,
  separate,
  type StemNetwork,
} from "../../src/ai/models/demucs/separate";
import { addInverse, spectrogram } from "../../src/ai/models/demucs/stft";

const tone = (n: number, f: number, amp = 0.5): Float32Array =>
  Float32Array.from(
    { length: n },
    (_, i) => amp * Math.sin((2 * Math.PI * f * i) / 44100),
  );

describe("Spektrogramm von HTDemucs", () => {
  it("hat die Form, die das Netz erwartet", () => {
    const s = spectrogram(tone(SEGMENT, 440), tone(SEGMENT, 880));
    expect(s.length).toBe(4 * BINS * FRAMES);
  });
  it("Hin- und Rückweg geben das Signal zurück (ohne Netz)", () => {
    const l = tone(SEGMENT, 440);
    const r = tone(SEGMENT, 1230, 0.3);
    const spec = spectrogram(l, r);
    const out: [Float32Array, Float32Array] = [
      new Float32Array(SEGMENT),
      new Float32Array(SEGMENT),
    ];
    addInverse(spec, 0, out);
    let err = 0;
    let ref = 0;
    for (let i = 2000; i < SEGMENT - 2000; i++) {
      err +=
        ((out[0][i] ?? 0) - (l[i] ?? 0)) ** 2 +
        ((out[1][i] ?? 0) - (r[i] ?? 0)) ** 2;
      ref += (l[i] ?? 0) ** 2 + (r[i] ?? 0) ** 2;
    }
    expect(10 * Math.log10(ref / err)).toBeGreaterThan(60);
  });
  it("legt eine Sinusfrequenz in den richtigen Bin", () => {
    const f = 100 * (44100 / 4096);
    const s = spectrogram(tone(SEGMENT, f), new Float32Array(SEGMENT));
    const frame = 100;
    const mag = (k: number): number =>
      Math.hypot(
        s[k * FRAMES + frame] ?? 0,
        s[(BINS + k) * FRAMES + frame] ?? 0,
      );
    let best = 0;
    for (let k = 0; k < BINS; k++) if (mag(k) > mag(best)) best = k;
    expect(best).toBe(100);
  });
});

describe("Abschnitte", () => {
  it("überlappen um 25 % und decken das Stück ab", () => {
    const n = SEGMENT * 3;
    const starts = segmentStarts(n);
    expect(starts[1]).toBe(STRIDE);
    expect(STRIDE).toBe(257985);
    expect((starts.at(-1) ?? 0) + SEGMENT).toBeGreaterThanOrEqual(n);
  });
  it("fügt Abschnitte nahtlos zusammen (Attrappe legt alles in 'other')", async () => {
    const n = Math.round(SEGMENT * 1.6);
    const l = tone(n, 330);
    const r = tone(n, 550, 0.2);
    const seen: number[] = [];
    const net: StemNetwork = {
      run(wave) {
        const time = new Float32Array(4 * 2 * SEGMENT);
        time.set(wave.subarray(0, SEGMENT), 2 * 2 * SEGMENT);
        time.set(wave.subarray(SEGMENT), (2 * 2 + 1) * SEGMENT);
        return Promise.resolve({
          spec: new Float32Array(4 * 4 * BINS * FRAMES),
          time,
        });
      },
    };
    const out = await separate(l, r, net, (p) => seen.push(p));
    expect(seen.at(-1)).toBe(1);
    expect(seen.length).toBe(segmentStarts(n).length);
    let err = 0;
    for (let i = 0; i < n; i++)
      err +=
        ((out.other[0][i] ?? 0) - (l[i] ?? 0)) ** 2 +
        ((out.other[1][i] ?? 0) - (r[i] ?? 0)) ** 2;
    expect(Math.sqrt(err / n)).toBeLessThan(1e-4);
    for (const s of STEM_NAMES.filter((x) => x !== "other"))
      expect(
        out[s][0].reduce((m, v) => Math.max(m, Math.abs(v)), 0),
      ).toBeLessThan(1e-3); // nur der (winzige) Mittelwert, der wie im Original auf jede Spur zurückgerechnet wird
  });
  it("bricht auf Wunsch ab", async () => {
    const ctl = new AbortController();
    ctl.abort();
    const net: StemNetwork = {
      run: () => Promise.reject(new Error("darf nicht laufen")),
    };
    await expect(
      separate(tone(1000, 100), tone(1000, 100), net, undefined, ctl.signal),
    ).rejects.toThrow("abgebrochen");
  });
});

describe("Katalog", () => {
  it("nennt Größe und Prüfsumme", () => {
    expect(STEM_MODELS.htdemucs.sha).toMatch(/^[0-9a-f]{64}$/);
    expect(STEM_MODELS.htdemucs.bytes).toBe(180534758);
  });
});
