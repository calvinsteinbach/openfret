import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeTrack, summarizePcm } from "../../src/audio";

const g = JSON.parse(readFileSync("tests/golden/decode.json", "utf8")) as {
  n: number;
  sr: number;
  peaks: number[];
  monoLen: number;
  mono: number[];
};
const sr = 44100;
const len = 44100 * 2 + 37;
const mk = (ph: number): Float32Array => {
  const a = new Float32Array(len);
  for (let i = 0; i < len; i++)
    a[i] =
      Math.sin(i * 0.01 * (1 + ph)) *
      (0.2 + 0.8 * Math.abs(Math.sin(i / 20000))) *
      (i % 9000 < 300 ? 1 : 0.3);
  return a;
};
const chans = [mk(0), mk(0.5)];
const buf = {
  numberOfChannels: 2,
  length: len,
  sampleRate: sr,
  getChannelData: (k: number) => chans[k] ?? new Float32Array(0),
};

describe("Dekodieren", () => {
  it("Wellenform und Mono-Signal entsprechen dem früheren Code", () => {
    const r = summarizePcm(buf);
    expect(r.peaks.length).toBe(g.n);
    expect(r.sr).toBe(g.sr);
    expect(Array.from(r.peaks)).toEqual(g.peaks);
    expect(r.mono.length).toBe(g.monoLen);
    expect(Array.from(r.mono)).toEqual(g.mono);
  });
  it("decodeTrack nutzt den Browser-Kontext und liefert den Puffer mit", async () => {
    class Fake {
      decodeAudioData(_d: ArrayBuffer, ok: (b: unknown) => void): void {
        ok(buf);
      }
    }
    (globalThis as Record<string, unknown>)["OfflineAudioContext"] = Fake;
    try {
      const r = await decodeTrack(new Blob([new Uint8Array(4)]));
      expect(r.peaks.length).toBe(g.n);
      expect(r.buf).toBe(buf);
    } finally {
      Reflect.deleteProperty(globalThis, "OfflineAudioContext");
    }
  });
  it("stille Datei ergibt Nullen statt NaN", () => {
    const silent = {
      numberOfChannels: 1,
      length: 1000,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(1000),
    };
    const r = summarizePcm(silent);
    expect([...r.peaks].every((v) => v === 0)).toBe(true);
    expect([...r.mono].every((v) => v === 0)).toBe(true);
  });
  it("ohne Browser-Unterstützung gibt es einen klaren Fehler", async () => {
    await expect(decodeTrack(new Blob([]))).rejects.toThrow(
      "nicht unterstützt",
    );
  });
});
