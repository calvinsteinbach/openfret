import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Metronome, type BeatInfo } from "../../src/audio/Metronome";
import { createFakeContext, type FakeContext } from "../helpers/fake-audio";

/** Aufgezeichneter Ablauf des früheren Taktgebers (public/audio.js) mit Attrappen-Audiokontext und simulierter Zeit. */
interface Golden {
  scenes: Record<string, Record<string, unknown>>;
  out: Record<
    string,
    { clicks: unknown[]; calls: unknown[][]; keepAlive: number; bpm: number }
  >;
}
const golden = JSON.parse(
  readFileSync("tests/golden/metronome-schedule.json", "utf8"),
) as Golden;

let ctx: FakeContext;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  ctx = createFakeContext();
  Object.defineProperty(ctx, "currentTime", { get: () => Date.now() / 1000 });
});
afterEach(() => vi.useRealTimers());

const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

describe("Taktgeber: Ablauf wie zuvor", () => {
  it.each(Object.keys(golden.scenes))("%s", async (name) => {
    const m = new Metronome({ ac: () => ctx as unknown as AudioContext });
    Object.assign(m, golden.scenes[name]);
    const calls: unknown[][] = [];
    m.onBeat = (p: number, i: BeatInfo) =>
      calls.push(["beat", Date.now(), p, { ...i }]);
    m.onBar = (b: number, c: boolean) => calls.push(["bar", Date.now(), b, c]);
    m.onBpm = (v: number) => calls.push(["bpm", Date.now(), v]);
    m.start();
    await vi.advanceTimersByTimeAsync(6000);
    m.stop();
    await vi.advanceTimersByTimeAsync(200);
    const expected = golden.out[name];
    expect(plain(ctx.recorded.filter((r) => r.freq !== 40))).toEqual(
      expected?.clicks,
    );
    expect(calls).toEqual(expected?.calls);
    expect(ctx.recorded.filter((r) => r.freq === 40)).toHaveLength(
      expected?.keepAlive ?? -1,
    );
    expect(m.bpm).toBe(expected?.bpm);
  });
});

describe("Taktgeber: Verhalten", () => {
  it("läuft nach stop nicht weiter und startet nicht doppelt", async () => {
    const m = new Metronome({ ac: () => ctx as unknown as AudioContext });
    m.start();
    m.start();
    await vi.advanceTimersByTimeAsync(1000);
    const n = ctx.recorded.length;
    m.stop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(ctx.recorded.length).toBe(n);
    expect(m.running).toBe(false);
  });
  it("Klicks liegen im exakten Abstand der Audiozeit, unabhängig vom Timer", async () => {
    const m = new Metronome({ ac: () => ctx as unknown as AudioContext });
    m.bpm = 120;
    m.start();
    await vi.advanceTimersByTimeAsync(3000);
    m.stop();
    const starts = ctx.recorded
      .filter((r) => r.freq !== 40)
      .map((r) => r.start);
    for (let i = 1; i < starts.length; i++)
      expect((starts[i] ?? 0) - (starts[i - 1] ?? 0)).toBeCloseTo(0.5, 9);
  });
  it("Anzeige-Rückrufe nach stop kommen nicht mehr", async () => {
    const m = new Metronome({ ac: () => ctx as unknown as AudioContext });
    const beats: number[] = [];
    m.onBeat = (p) => beats.push(p);
    m.start();
    await vi.advanceTimersByTimeAsync(300);
    m.stop();
    const n = beats.length;
    await vi.advanceTimersByTimeAsync(2000);
    expect(beats.length).toBe(n);
  });
});
