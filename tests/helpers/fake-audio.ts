/**
 * Attrappe für den Web-Audio-Kontext. Sie führt nichts aus, sondern zeichnet auf, was geplant wird
 * (Oszillatoren, Rauschquellen, Lautstärkeverläufe), damit Tests das Timing prüfen können, ohne Ton.
 */
export interface Recorded {
  kind: "osc" | "noise";
  /** Planzeit des Starts in Sekunden der Audiozeit. */
  start: number;
  stop: number | null;
  freq?: number;
  type?: string;
  filter?: { type: string; frequency: number };
  /** Lautstärkeverlauf als Liste (Verfahren, Wert, Zeit). */
  gain: [string, number, number][];
}

export interface FakeContext {
  state: string;
  currentTime: number;
  sampleRate: number;
  destination: object;
  recorded: Recorded[];
  resumed: number;
  onstatechange: (() => void) | null;
  resume(): Promise<void>;
  createGain(): unknown;
  createBuffer(channels: number, length: number, rate: number): unknown;
  createOscillator(): unknown;
  createBufferSource(): unknown;
  createBiquadFilter(): unknown;
  createStereoPanner?: undefined;
}

export function createFakeContext(): FakeContext {
  const recorded: Recorded[] = [];
  const param = (initial = 0, log?: [string, number, number][]) => ({
    value: initial,
    setValueAtTime: (v: number, t: number) => void log?.push(["set", v, t]),
    linearRampToValueAtTime: (v: number, t: number) =>
      void log?.push(["lin", v, t]),
    exponentialRampToValueAtTime: (v: number, t: number) =>
      void log?.push(["exp", v, t]),
  });
  const node = (extra: object = {}) => {
    const n: Record<string, unknown> = {
      connect: (to: unknown) => to ?? n,
      disconnect: () => undefined,
      ...extra,
    };
    return n;
  };
  const ctx: FakeContext = {
    state: "running",
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    recorded,
    resumed: 0,
    onstatechange: null,
    resume: async () => {
      ctx.resumed++;
    },
    createGain() {
      const g = node({ gain: param(1) });
      // Verläufe gehören zum Gain; der Aufnehmer ordnet sie dem nächsten gestarteten Klang zu.
      (g as { log: [string, number, number][] }).log = [];
      (g as { gain: ReturnType<typeof param> }).gain = param(
        1,
        (g as { log: [string, number, number][] }).log,
      );
      return g;
    },
    createBuffer(channels, length) {
      return {
        length,
        numberOfChannels: channels,
        getChannelData: () => new Float32Array(length),
      };
    },
    createOscillator() {
      const rec: Recorded = { kind: "osc", start: -1, stop: null, gain: [] };
      const o: Record<string, unknown> = node({
        frequency: param(0),
        start: (t: number) => {
          rec.start = t;
          rec.freq = (o.frequency as { value: number }).value;
          rec.type = o.type as string;
          recorded.push(rec);
        },
        stop: (t: number) => void (rec.stop = t),
      });
      o.connect = (to: unknown) => {
        const log = (to as { log?: [string, number, number][] }).log;
        if (log) rec.gain = log;
        return to;
      };
      return o;
    },
    createBufferSource() {
      const rec: Recorded = { kind: "noise", start: -1, stop: null, gain: [] };
      const s: Record<string, unknown> = node({
        start: (t: number) => {
          rec.start = t;
          recorded.push(rec);
        },
        stop: (t: number) => void (rec.stop = t),
      });
      s.connect = (to: unknown) => {
        const f = to as { type?: string; frequency?: { value: number } };
        if (f?.type)
          rec.filter = { type: f.type, frequency: f.frequency?.value ?? 0 };
        // Kette Filter → Gain: der Gain wird beim nächsten connect des Filters bekannt
        (to as { __rec?: Recorded }).__rec = rec;
        return to;
      };
      return s;
    },
    createBiquadFilter() {
      const f: Record<string, unknown> = node({
        type: "",
        frequency: param(0),
      });
      const origConnect = f.connect as (t: unknown) => unknown;
      f.connect = (to: unknown) => {
        const rec = (f as { __rec?: Recorded }).__rec;
        const log = (to as { log?: [string, number, number][] }).log;
        if (rec && log) {
          rec.gain = log;
          rec.filter = {
            type: f.type as string,
            frequency: (f.frequency as { value: number }).value,
          };
        }
        return origConnect(to);
      };
      return f;
    },
  };
  return ctx;
}
