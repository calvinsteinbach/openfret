import { describe, expect, it } from "vitest";
import { encodeWav } from "../../src/audio/wav";

describe("encodeWav", () => {
  it("schreibt Kopf und Samples", async () => {
    const blob = encodeWav(
      [Float32Array.of(0, 1, -1, 2), Float32Array.of(0.5, 0, 0, -3)],
      44100,
    );
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + 4 * 2 * 2);
    const v = new DataView(await blob.arrayBuffer());
    const tag = (at: number): string =>
      String.fromCharCode(
        v.getUint8(at),
        v.getUint8(at + 1),
        v.getUint8(at + 2),
        v.getUint8(at + 3),
      );
    expect(tag(0)).toBe("RIFF");
    expect(tag(8)).toBe("WAVE");
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getInt16(44, true)).toBe(0);
    expect(v.getInt16(46, true)).toBe(16384);
    expect(v.getInt16(48, true)).toBe(32767);
    expect(v.getInt16(52, true)).toBe(-32768);
    expect(v.getInt16(56, true)).toBe(32767); // begrenzt
    expect(v.getInt16(58, true)).toBe(-32768);
  });
});
