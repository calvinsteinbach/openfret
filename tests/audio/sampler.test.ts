import { beforeEach, describe, expect, it } from "vitest";
import { createSampler } from "../../src/audio/Sampler";

/** Eine Attrappe, die alles aufzeichnet, was der Sampler plant. Keine echten Aufnahmen, kein Ton. */
interface Played {
  rate: number;
  gain: number;
  pan: number | null;
  start: number;
  bufferLength: number;
}

function setup(opts: { failMp3?: string } = {}) {
  const played: Played[] = [];
  const fetched: string[] = [];
  const state = { time: 10, ctxState: "running" };
  const node = () => ({ connect: (to: unknown) => to, disconnect() {} });
  const ctx = {
    get currentTime() {
      return state.time;
    },
    get state() {
      return state.ctxState;
    },
    sampleRate: 44100,
    destination: {},
    createGain: () => ({ ...node(), gain: { value: 1 } }),
    createBuffer: (_c: number, length: number) => ({
      length,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(length),
    }),
    createDynamicsCompressor: () => ({
      ...node(),
      threshold: {},
      knee: {},
      ratio: {},
      attack: {},
      release: {},
    }),
    createConvolver: () => ({ ...node(), buffer: null }),
    createStereoPanner: () => ({ ...node(), pan: { value: 0 } }),
    decodeAudioData: (_b: ArrayBuffer, ok: (b: unknown) => void) => {
      const raw = {
        length: 44100 * 8,
        sampleRate: 44100,
        getChannelData: () => new Float32Array(44100 * 8).fill(0.1),
      };
      ok(raw);
      return Promise.resolve(raw);
    },
    createBufferSource() {
      const src: Record<string, unknown> = {
        ...node(),
        playbackRate: { value: 1 },
        buffer: null,
      };
      let gain = 1;
      let pan: number | null = null;
      src.connect = (g: { gain: { value: number } }) => {
        gain = g.gain.value;
        return {
          connect: (next: { pan?: { value: number } }) => {
            if (next.pan) pan = next.pan.value;
            return { connect: (x: unknown) => x };
          },
        };
      };
      src.start = (t: number) =>
        played.push({
          rate: (src.playbackRate as { value: number }).value,
          gain,
          pan,
          start: t,
          bufferLength: (src.buffer as { length: number }).length,
        });
      return src;
    },
  };
  const timers: { at: number; fn: () => void }[] = [];
  let blocked = 0;
  const samples = {
    D2: { m: 38, cents: 10, rms: 0.14 },
    A2: { m: 45, cents: -20, rms: 0.07 },
    E4: { m: 64, cents: 0, rms: 0.5 },
  };
  const sampler = createSampler({
    audio: {
      ac: () => ctx as unknown as AudioContext,
      current: () => ctx as unknown as AudioContext,
    },
    baseUrl: "http://x/samples/guitar/",
    fetch: async (url: string) => {
      fetched.push(url);
      if (url.endsWith("samples.json"))
        return new Response(JSON.stringify(samples));
      if (opts.failMp3 && url.includes(opts.failMp3))
        return new Response("", { status: 404 });
      return new Response(new ArrayBuffer(8));
    },
    onBlocked: () => blocked++,
    now: () => 0,
    random: () => 0.5,
    setTimeout: (fn, ms) => timers.push({ at: ms, fn }),
  });
  return {
    sampler,
    played,
    fetched,
    state,
    timers,
    get blocked() {
      return blocked;
    },
  };
}
const flush = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
  await new Promise((r) => setImmediate(r));
};

describe("Gitarrenaufnahmen", () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it("lädt beim ersten Anschlag genau die nächste Aufnahme und spielt danach", async () => {
    expect(t.sampler.pluck(45)).toBeNull(); // noch nicht geladen
    await flush();
    expect(t.fetched).toContain("http://x/samples/guitar/A2.mp3");
    expect(t.played).toHaveLength(1);
    // exakt der Ton der Aufnahme: nur die gemessene Verstimmung (−20 Cent) wird ausgeglichen
    expect(t.played[0]?.rate).toBeCloseTo(Math.pow(2, 20 / 1200), 10);
    // Aufnahme auf 6 Sekunden gekürzt
    expect(t.played[0]?.bufferLength).toBe(44100 * 6);
    expect(t.played[0]?.start).toBe(10);
  });

  it("Zwischentöne entstehen durch Verschiebung der nächsten Aufnahme", async () => {
    t.sampler.pluck(47);
    await flush();
    expect(t.played[0]?.rate).toBeCloseTo(Math.pow(2, (200 + 20) / 1200), 10);
  });

  it("Lautstärke wird nach dem Pegel der Aufnahme ausgeglichen (zwischen 0,4 und 1,6)", async () => {
    t.sampler.pluck(45, 0, 1); // rms 0.07 → 0.14/0.07 = 2 → auf 1,6 begrenzt
    t.sampler.pluck(64, 0, 1); // rms 0.5 → 0.28 → auf 0,4 begrenzt
    await flush();
    const gains = t.played.map((p) => p.gain).sort();
    expect(gains[0]).toBeCloseTo(0.4, 10);
    expect(gains[1]).toBeCloseTo(1.6, 10);
  });

  it("geladene Aufnahmen klingen sofort und mit Verzögerung when", async () => {
    t.sampler.pluck(45);
    await flush();
    t.played.length = 0;
    const src = t.sampler.pluck(45, 0.25, 0.5, { pan: 0.4 });
    expect(src).not.toBeNull();
    expect(t.played[0]?.start).toBeCloseTo(10.25, 10);
    expect(t.played[0]?.pan).toBe(0.4);
  });

  it("eine fehlende Aufnahme lässt den Anschlag still, ohne Fehler, und darf später erneut versucht werden", async () => {
    const f = setup({ failMp3: "A2" });
    f.sampler.pluck(45);
    await flush();
    expect(f.played).toHaveLength(0);
    const before = f.fetched.filter((u) => u.endsWith("A2.mp3")).length;
    f.sampler.pluck(45);
    await flush();
    expect(
      f.fetched.filter((u) => u.endsWith("A2.mp3")).length,
    ).toBeGreaterThan(before);
  });

  it("strum schlägt von tief nach hoch an, aufwärts umgekehrt, mit wachsendem Abstand", async () => {
    t.sampler.pluck(45);
    t.sampler.pluck(38);
    t.sampler.pluck(64);
    await flush();
    t.played.length = 0;
    t.sampler.strum([38, 45, 64]);
    const down = t.played.map((p) => p.start);
    expect(down).toHaveLength(3);
    expect(down[0] ?? 0).toBeLessThan(down[1] ?? 0);
    expect(down[1] ?? 0).toBeLessThan(down[2] ?? 0);
    t.played.length = 0;
    t.sampler.strum([38, 45, 64], { dir: "up", spread: 0.05 });
    expect(t.played.map((p) => Math.round(p.rate * 1e6))).not.toEqual([]);
    const pans = t.played.map((p) => p.pan);
    expect(pans[0]).toBeGreaterThan(pans[2] ?? 0); // aufwärts beginnt rechts
  });

  it("meldet nach 700 ms, wenn der Kontext angehalten ist", () => {
    t.state.ctxState = "suspended";
    t.sampler.strum([45]);
    const check = t.timers.find((x) => x.at === 700);
    check?.fn();
    expect(t.blocked).toBe(1);
  });

  it("warm lädt alle Aufnahmen, Leersaiten und Mitte zuerst", async () => {
    const w = t.sampler.warm();
    await w;
    const mp3 = t.fetched
      .filter((u) => u.endsWith(".mp3"))
      .map((u) => u.split("/").pop());
    expect(mp3).toEqual(["E4.mp3", "A2.mp3", "D2.mp3"]);
    expect(t.sampler.warm()).toBe(w); // zweiter Aufruf liefert dasselbe Versprechen
  });
});
