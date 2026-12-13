/**
 * Echte Gitarrenaufnahmen: 37 Einzeltöne einer Akustikgitarre (D2 bis D5), Aufnahmen der University of Iowa (Musical
 * Instrument Samples, frei nutzbar), über tonejs-instruments. Jeder Ton ist auf 6 Sekunden gekürzt. Die Stimmung jeder
 * Aufnahme wurde nachgemessen und wird beim Abspielen ausgeglichen (samples.json), damit der Referenzton im Stimmgerät
 * genau stimmt. Zwischentöne entstehen durch kleine Tonhöhenverschiebung.
 */
import type { AudioContextProvider } from "./context";

export interface SampleMeta {
  /** MIDI-Nummer der Aufnahme. */
  readonly m: number;
  /** Gemessene Verstimmung in Cent. */
  readonly cents?: number;
  /** Effektivpegel der Aufnahme, für den Lautstärkeausgleich. */
  readonly rms?: number;
}

interface Loaded {
  buf: AudioBuffer;
  cents: number;
  gain: number;
}

export interface PluckOptions {
  /** Stereoposition, -1 bis 1. */
  pan?: number | undefined;
}

export interface StrumOptions extends PluckOptions {
  spread?: number;
  dir?: "up" | "down";
}

export interface SamplerDeps {
  audio: Pick<AudioContextProvider, "ac" | "current">;
  /** Ordner mit samples.json und den .mp3-Dateien, mit Schrägstrich am Ende. */
  baseUrl: string;
  fetch: (url: string) => Promise<Response>;
  /** Wird aufgerufen, wenn der Ton ausbleibt, weil der Audio-Kontext angehalten ist (iOS). */
  onBlocked?: () => void;
  now?: () => number;
  random?: () => number;
  setTimeout?: (handler: () => void, ms: number) => unknown;
}

const OPEN_STRINGS = [40, 45, 50, 55, 59, 64];

export function createSampler(deps: SamplerDeps) {
  const { audio, baseUrl } = deps;
  const now = deps.now ?? ((): number => performance.now());
  const random = deps.random ?? Math.random;
  const later =
    deps.setTimeout ?? ((h: () => void, ms: number) => setTimeout(h, ms));

  let meta: Readonly<Record<string, SampleMeta>> | null = null;
  let byMidi = new Map<number, string>();
  let keys: number[] = [];
  const loaded = new Map<number, Loaded>();
  const loads = new Map<string, Promise<void>>();
  let allLoaded: Promise<void> | null = null;
  /** Anzahl wartender Anschläge: solange gewartet wird, lädt der Hintergrund nicht weiter. */
  let waiting = 0;
  let bus: { ctx: AudioContext; input: GainNode } | null = null;

  async function getMeta(): Promise<Readonly<Record<string, SampleMeta>>> {
    if (meta) return meta;
    const r = await deps.fetch(baseUrl + "samples.json");
    if (!r.ok) throw new Error("samples.json");
    const m = (await r.json()) as Record<string, SampleMeta>;
    meta = m;
    byMidi = new Map(Object.entries(m).map(([name, s]) => [s.m, name]));
    keys = [...byMidi.keys()].sort((x, y) => x - y);
    return m;
  }

  const nearestKey = (midi: number): number => {
    let best = keys[0] ?? midi;
    let bestDistance = Infinity;
    for (const k of keys) {
      const d = Math.abs(k - midi);
      if (d < bestDistance) {
        bestDistance = d;
        best = k;
      }
    }
    return best;
  };

  /** Eine Aufnahme laden und dekodieren (nur einmal, bei Fehlern darf es später noch einmal versucht werden). */
  function loadNote(name: string): Promise<void> {
    const existing = loads.get(name);
    if (existing) return existing;
    const p = (async () => {
      const c = audio.ac();
      const r = await deps.fetch(baseUrl + name + ".mp3");
      if (!r.ok) throw new Error(name);
      const bytes = await r.arrayBuffer();
      // Ältere Safari-Versionen kennen nur die Rückruf-Form, neuere liefern ein Promise: beides wird bedient.
      const raw = await new Promise<AudioBuffer>((ok, no) => {
        const q = c.decodeAudioData(bytes, ok, no) as
          Promise<AudioBuffer> | undefined;
        if (q && q.then) q.then(ok, no);
      });
      const len = Math.min(raw.length, Math.floor(raw.sampleRate * 6));
      const buf = c.createBuffer(1, len, raw.sampleRate);
      const src = raw.getChannelData(0).subarray(0, len);
      const out = buf.getChannelData(0);
      const fade = Math.floor(raw.sampleRate * 0.5);
      for (let i = 0; i < len; i++)
        out[i] = (src[i] ?? 0) * (len - i < fade ? (len - i) / fade : 1);
      const m = meta?.[name];
      if (!m) throw new Error(name);
      loaded.set(m.m, {
        buf,
        cents: m.cents ?? 0,
        gain: Math.max(0.4, Math.min(1.6, 0.14 / (m.rms || 0.14))),
      });
    })();
    loads.set(name, p);
    p.catch(() => loads.delete(name));
    return p;
  }

  /** Genau die Aufnahme laden, die für diesen Ton gebraucht wird (schnell, ca. 100 bis 300 KB). */
  async function ensureNote(midi: number): Promise<number> {
    waiting++;
    try {
      await getMeta();
      const k = nearestKey(midi);
      const name = byMidi.get(k);
      if (name === undefined) throw new Error("Keine Aufnahme");
      await loadNote(name);
      return k;
    } finally {
      waiting--;
    }
  }

  /** Alle Aufnahmen im Hintergrund laden (drei gleichzeitig, das schont den Speicher). */
  function warm(): Promise<void> {
    if (allLoaded) return allLoaded;
    allLoaded = (async () => {
      const m = await getMeta();
      // Reihenfolge: zuerst die Leersaiten und die Mitte des Tonumfangs, dann der Rest
      const rank = (n: string): number => {
        const midi = m[n]?.m ?? 0;
        const o = Math.min(...OPEN_STRINGS.map((x) => Math.abs(x - midi)));
        return o * 10 + Math.abs(midi - 55);
      };
      const names = [...byMidi.values()].sort((x, y) => rank(x) - rank(y));
      let k = 0;
      await Promise.all(
        [0, 1, 2].map(async () => {
          while (k < names.length) {
            while (waiting > 0)
              await new Promise((r) => later(() => r(null), 40));
            try {
              await loadNote(names[k++] ?? "");
            } catch {
              /* diese Aufnahme fehlt, die anderen sind trotzdem nutzbar */
            }
          }
        }),
      );
    })().catch(() => {
      allLoaded = null;
    });
    return allLoaded;
  }

  /** Ausgang: leichter Raum und ein Begrenzer, damit sechs Saiten zusammen nicht übersteuern. */
  function getBus(): { ctx: AudioContext; input: GainNode } {
    const c = audio.ac();
    if (bus && bus.ctx === c) return bus;
    const input = c.createGain();
    const dry = c.createGain();
    const wet = c.createGain();
    const comp = c.createDynamicsCompressor();
    const conv = c.createConvolver();
    dry.gain.value = 0.86;
    wet.gain.value = 0.2;
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    // Raumimpuls: kurzes, dunkles, abklingendes Rauschen (ca. 0,45 s)
    const sr = c.sampleRate;
    const n = Math.floor(sr * 0.45);
    const ir = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let k = 0; k < n; k++) {
        lp = 0.72 * lp + 0.28 * (random() * 2 - 1);
        d[k] = lp * Math.exp(-k / (sr * 0.11)) * (k < 90 ? k / 90 : 1);
      }
    }
    conv.buffer = ir;
    input.connect(dry).connect(comp);
    input.connect(conv).connect(wet).connect(comp);
    comp.connect(c.destination);
    bus = { ctx: c, input };
    return bus;
  }

  function playSample(
    midi: number,
    when: number,
    gain: number,
    pan: number | undefined,
    key: number,
  ): AudioBufferSourceNode | null {
    const s = loaded.get(key);
    if (!s) return null;
    const c = audio.ac();
    const src = c.createBufferSource();
    const g = c.createGain();
    const out = getBus().input;
    const t = c.currentTime + when;
    src.buffer = s.buf;
    // Verschiebung zum gewünschten Ton und Ausgleich der gemessenen Verstimmung
    src.playbackRate.value = Math.pow(2, ((midi - key) * 100 - s.cents) / 1200);
    g.gain.value = gain * s.gain;
    if (c.createStereoPanner && pan) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      src.connect(g).connect(p).connect(out);
    } else src.connect(g).connect(out);
    src.start(t);
    return src;
  }

  /**
   * Eine Saite anzupfen. Ist die Aufnahme noch nicht geladen, kommt der Ton, sobald genau sie da ist, und
   * die Wartezeit wird von der Verzögerung abgezogen.
   */
  function pluck(
    midi: number,
    when = 0,
    gain = 0.5,
    opts: PluckOptions = {},
  ): AudioBufferSourceNode | null {
    audio.ac(); // im Fingertipp den Audio-Kontext freischalten
    if (meta) {
      const k = nearestKey(midi);
      if (loaded.has(k)) return playSample(midi, when, gain, opts.pan, k);
    }
    const t0 = now();
    ensureNote(midi)
      .then((k) =>
        playSample(
          midi,
          Math.max(0, when - (now() - t0) / 1000),
          gain,
          opts.pan,
          k,
        ),
      )
      .catch(() => undefined);
    void warm();
    return null;
  }

  /**
   * Akkord anschlagen wie mit der Hand: abwärts von tief nach hoch (oder aufwärts), mit kleinen Unregelmäßigkeiten in
   * Abstand, Lautstärke und Stimmung und leichter Verteilung im Stereobild.
   */
  function strum(
    midis: readonly number[],
    spreadOrOptions: number | StrumOptions = 0.03,
    options: StrumOptions = {},
  ): void {
    let spread: number;
    let opts: StrumOptions;
    if (typeof spreadOrOptions === "object") {
      opts = spreadOrOptions;
      spread = opts.spread ?? 0.03;
    } else {
      spread = spreadOrOptions;
      opts = options;
    }
    const up = opts.dir === "up";
    const order = up ? [...midis].reverse() : [...midis];
    const n = order.length;
    const rnd = (): number => random() * 2 - 1;
    // Kommt kein Ton zustande, weil iOS den Audio-Kontext angehalten hat, sagt die App es, statt still zu bleiben
    later(() => {
      const c = audio.current();
      if (c && c.state !== "running") deps.onBlocked?.();
    }, 700);
    let t = 0;
    order.forEach((m, i) => {
      const pos = i / Math.max(1, n - 1);
      const vel =
        (up ? 0.78 + 0.22 * pos : 1 - 0.22 * pos) * (1 + rnd() * 0.08);
      pluck(m, t + Math.max(0, rnd() * 0.004), 0.34 * vel, {
        pan: (up ? 1 - pos : pos) * 0.6 - 0.3,
      });
      t += spread * (1 + rnd() * 0.25);
    });
  }

  /** Referenzton fürs Stimmgerät. */
  const refTone = (midi: number): void => void pluck(midi, 0, 0.6);

  return { pluck, strum, refTone, warm };
}

export type Sampler = ReturnType<typeof createSampler>;
