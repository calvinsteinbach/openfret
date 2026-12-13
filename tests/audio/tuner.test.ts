import { describe, expect, it } from "vitest";
import { createAudioContextProvider } from "../../src/audio/context";
import {
  ChromaticTuner,
  PolyphonicTuner,
  type TunerDeps,
} from "../../src/audio/Tuner";

const SR = 44100;

function setup(fill: (buf: Float32Array) => void, openGate?: Promise<void>) {
  const frames: ((t: number) => void)[] = [];
  const modes: string[] = [];
  const stopped: number[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  let resumed = 0;
  let disconnected = 0;
  let clock = 0;
  const ctx = {
    state: "running",
    sampleRate: SR,
    resume: async () => void resumed++,
    onstatechange: null,
    createMediaStreamSource: () => ({
      connect: () => undefined,
      disconnect: () => void disconnected++,
    }),
    createAnalyser: () => ({
      fftSize: 0,
      smoothingTimeConstant: 0,
      minDecibels: 0,
      maxDecibels: 0,
      get frequencyBinCount() {
        return this.fftSize / 2;
      },
      getFloatTimeDomainData: fill,
      getFloatFrequencyData: (db: Float32Array) => db.fill(-100),
    }),
  };
  const audio = createAudioContextProvider({
    createContext: () => ctx as unknown as AudioContext,
  });
  const realMode = audio.audioMode;
  audio.audioMode = (m) => {
    modes.push(m);
    realMode(m);
  };
  const deps: TunerDeps = {
    audio,
    getUserMedia: async () => {
      await openGate;
      return {
        getTracks: () => [{ stop: () => void stopped.push(1) }],
      } as unknown as MediaStream;
    },
    requestFrame: (cb) => frames.push(cb),
    cancelFrame: () => undefined,
    now: () => clock,
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
  };
  return {
    deps,
    frames,
    modes,
    stopped,
    timers,
    get resumed() {
      return resumed;
    },
    get disconnected() {
      return disconnected;
    },
    tick: (t: number) => {
      clock = t;
      frames.pop()?.(t);
    },
  };
}
const sine = (f: number) => (buf: Float32Array) => {
  for (let i = 0; i < buf.length; i++)
    buf[i] =
      0.3 * Math.sin((2 * Math.PI * f * i) / SR) +
      0.15 * Math.sin((4 * Math.PI * f * i) / SR);
};

describe("Chromatisches Stimmgerät", () => {
  it("meldet den geglätteten Ton, erst nach drei passenden Messungen", async () => {
    const t = setup(sine(110));
    const got: (number | null)[] = [];
    const tuner = new ChromaticTuner(t.deps, (m) => got.push(m));
    await tuner.start();
    expect(t.modes).toContain("auto");
    for (let i = 1; i <= 4; i++) t.tick(i * 50);
    expect(got.slice(0, 2)).toEqual([null, null]);
    expect(got[2]).toBeCloseTo(45, 1); // A2
    expect(got[3]).toBeCloseTo(45, 1);
  });

  it("drosselt auf eine Messung alle 45 ms und meldet Stille als null", async () => {
    let loud = true;
    const t = setup((b) => (loud ? sine(110)(b) : b.fill(0)));
    const got: unknown[] = [];
    const tuner = new ChromaticTuner(t.deps, (m) => got.push(m));
    await tuner.start();
    t.tick(50);
    t.tick(60); // zu früh
    expect(got).toHaveLength(1);
    loud = false;
    t.tick(120);
    expect(got.at(-1)).toBeNull();
  });

  it("stop gibt Mikrofon und Quelle frei, setzt Wiedergabemodus und weckt den Kontext", async () => {
    const t = setup(sine(110));
    const tuner = new ChromaticTuner(t.deps, () => undefined);
    await tuner.start();
    tuner.stop();
    expect(t.stopped).toHaveLength(1);
    expect(t.disconnected).toBe(1);
    expect(t.modes.at(-1)).toBe("playback");
    expect(t.resumed).toBeGreaterThan(0);
    expect(t.timers.at(-1)?.ms).toBe(150);
  });

  it("wird die Ansicht verlassen, bevor das Mikrofon freigegeben ist, wird es sofort wieder losgelassen", async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const t = setup(sine(110), gate);
    const tuner = new ChromaticTuner(t.deps, () => undefined);
    const starting = tuner.start();
    tuner.stop();
    open();
    await starting;
    expect(t.stopped).toHaveLength(1);
    expect(t.frames).toHaveLength(0);
  });
});

describe("Polyphones Stimmgerät", () => {
  it("liefert in jedem Durchgang den Zustand aller Saiten", async () => {
    const t = setup(() => undefined);
    const seen: number[] = [];
    const tuner = new PolyphonicTuner(
      t.deps,
      () => [82.41, 110],
      (s) => seen.push(s.length),
    );
    await tuner.start();
    t.tick(10);
    t.tick(20);
    expect(seen).toEqual([2, 2, 2]);
    tuner.stop();
    expect(tuner.state).toEqual([]);
    expect(t.stopped).toHaveLength(1);
  });
});
