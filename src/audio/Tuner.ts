/** Stimmgeräte mit Mikrofon: chromatisch (ein Ton) und polyphon (alle Saiten gleichzeitig). */
import { freqToMidi } from "../music/pitch/note";
import type { AudioContextProvider } from "./context";
import { fft } from "../core/dsp/fft";
import { analyzePitch } from "./dsp/pitch";
import { createStabilizer } from "./dsp/stabilizer";
import {
  analyzeKnownString,
  analyzeSpectrum,
  smoothStrings,
  type StringState,
} from "./dsp/polyphonic";

export interface TunerDeps {
  audio: AudioContextProvider;
  /** navigator.mediaDevices.getUserMedia */
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
  requestFrame(callback: (timeMs: number) => void): number;
  cancelFrame(handle: number): void;
  /** Zeit in ms, auch für das Auslaufen der Saiten. */
  now(): number;
  setTimeout(handler: () => void, ms: number): unknown;
  /**
   * Gemeinsames Mikrofon (optional): Beim Wechsel zwischen den Stimmgeräten bleibt der Mikrofonstrom offen, statt neu
   * angefragt zu werden. Ohne Pool öffnet jedes Gerät sein eigenes Mikrofon.
   */
  mic?: MicPool;
}

/** Ein geteiltes Mikrofon mit Nachlaufzeit: freigegeben wird erst, wenn es eine Weile niemand mehr braucht. */
export interface MicPool {
  acquire(constraints: MediaStreamConstraints): Promise<MediaStream>;
  /** onClosed läuft nur, wenn das Mikrofon tatsächlich geschlossen wurde (nicht, wenn es gleich weiterbenutzt wird). */
  release(stream: MediaStream, onClosed: () => void): void;
}

export function createMicPool(
  getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>,
  setTimer: (fn: () => void, ms: number) => unknown,
  graceMs = 600,
): MicPool {
  let stream: MediaStream | null = null;
  let pending: Promise<MediaStream> | null = null;
  let users = 0;
  let gen = 0;
  const live = (s: MediaStream): boolean =>
    s.getTracks().every((t) => t.readyState !== "ended");
  return {
    async acquire(c) {
      users++;
      gen++; // ein laufendes Schließen verwerfen
      if (stream && live(stream)) return stream;
      pending ??= getUserMedia(c).finally(() => (pending = null));
      try {
        stream = await pending;
      } catch (e) {
        users--;
        throw e;
      }
      return stream;
    },
    release(s, onClosed) {
      users = Math.max(0, users - 1);
      if (users > 0) return;
      const my = ++gen;
      setTimer(() => {
        if (my !== gen || users > 0) return; // inzwischen wieder benutzt
        s.getTracks().forEach((t) => t.stop());
        if (stream === s) stream = null;
        onClosed();
      }, graceMs);
    },
  };
}

const RAW_AUDIO: MediaStreamConstraints = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
};

/** Gemeinsame Mikrofonanbindung: öffnen, Quelle und Analyse anlegen, sauber wieder verlassen. */
class MicSession {
  stopped = false;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  protected raf = 0;

  constructor(protected readonly deps: TunerDeps) {}

  /** Öffnet das Mikrofon. Gibt null zurück, wenn die Ansicht inzwischen verlassen wurde. */
  protected async open(fftSize: number, smoothing: number) {
    const c = this.deps.audio.ac();
    this.deps.audio.audioMode("auto"); // iOS wählt für das Mikrofon selbst, ohne Zwang zum Telefon-Modus
    this.stopped = false;
    const { mic } = this.deps;
    const stream = mic
      ? await mic.acquire(RAW_AUDIO)
      : await this.deps.getUserMedia(RAW_AUDIO);
    if (this.stopped) {
      if (mic) mic.release(stream, () => this.resetAudio());
      else stream.getTracks().forEach((t) => t.stop());
      return null; // Ansicht schon verlassen
    }
    this.stream = stream;
    const source = c.createMediaStreamSource(stream);
    this.source = source;
    const analyser = c.createAnalyser();
    analyser.fftSize = fftSize;
    analyser.smoothingTimeConstant = smoothing;
    source.connect(analyser);
    return { c, analyser };
  }

  /** Mikrofon verlassen: Quelle trennen, Audiomodus zurück auf Wiedergabe, Kontext wecken (sonst bleibt iOS stumm). */
  protected leave(): void {
    this.stopped = true;
    this.deps.cancelFrame(this.raf);
    try {
      this.source?.disconnect();
    } catch {
      /* schon getrennt */
    }
    this.source = null;
    const stream = this.stream;
    this.stream = null;
    if (this.deps.mic) {
      // offen lassen, falls gleich das andere Stimmgerät übernimmt; erst beim echten Schließen zurück auf Wiedergabe
      if (stream) this.deps.mic.release(stream, () => this.resetAudio());
      return;
    }
    stream?.getTracks().forEach((t) => t.stop());
    this.resetAudio();
  }

  private resetAudio(): void {
    const { audio } = this.deps;
    audio.audioMode("playback");
    try {
      const c = audio.ac();
      c.resume().catch(() => undefined);
      this.deps.setTimeout(() => {
        audio.audioMode("playback");
        if (c.state !== "running") c.resume().catch(() => undefined);
      }, 150);
    } catch {
      /* kein Kontext */
    }
  }
}

/** Chromatisch: MPM mit Oberton-Verfeinerung, Fenster 16384 Werte (tiefe Saiten brauchen viele Perioden), rund 20 Messungen pro Sekunde. */
export class ChromaticTuner extends MicSession {
  private readonly stab = createStabilizer();
  private last = 0;

  /** onPitch bekommt den geglätteten MIDI-Ton (null, wenn unsicher), den Pegel und die Klarheit. */
  constructor(
    deps: TunerDeps,
    private readonly onPitch: (
      midi: number | null,
      rms: number,
      clarity: number,
    ) => void,
    /** Sollfrequenzen der Saiten (leer: nur allgemeine Erkennung) */
    private readonly getFreqs: () => readonly number[] = () => [],
  ) {
    super(deps);
  }

  async start(): Promise<void> {
    const session = await this.open(16384, 0);
    if (!session) return;
    const { c, analyser } = session;
    const buf = new Float32Array(analyser.fftSize);
    const loop = (t: number): void => {
      this.raf = this.deps.requestFrame(loop);
      if (t - this.last < 45) return;
      this.last = t;
      analyser.getFloatTimeDomainData(buf);
      const r = analyzePitch(buf, c.sampleRate, {
        minF: 30,
        maxF: 1400,
        minRms: 0.001,
      });
      // Bei bekannten Saiten zuerst über deren Obertöne suchen (tiefe Saiten, schwacher Grundton, Oktavfehler)
      const freqs = this.getFreqs();
      const known = freqs.length
        ? analyzeKnownString(buf, c.sampleRate, freqs, fft)
        : null;
      // Eine Quelle zur Zeit: die Obertonsuche der Sollsaiten, sonst die allgemeine Erkennung
      const raw = known
        ? freqToMidi(known.f)
        : r.f > 0
          ? freqToMidi(r.f)
          : null;
      const out = this.stab.push(raw, t);
      const rms = known ? Math.max(r.rms, 0.002) : r.rms;
      this.onPitch(out, rms, known ? 1 : r.clarity);
    };
    this.raf = this.deps.requestFrame(loop);
  }

  stop(): void {
    this.stab.reset();
    this.leave();
  }
}

/** Polyphon: Spektrum mit 32768 Punkten, pro Saite werden die ersten Obertöne an der Sollfrequenz gesucht. */
export class PolyphonicTuner extends MicSession {
  state: StringState[] = [];

  constructor(
    deps: TunerDeps,
    private readonly getFreqs: () => readonly number[],
    private readonly onFrame: (state: StringState[]) => void,
  ) {
    super(deps);
  }

  async start(): Promise<void> {
    const session = await this.open(32768, 0.55);
    if (!session) return;
    const { c, analyser } = session;
    analyser.minDecibels = -120;
    analyser.maxDecibels = -10;
    const db = new Float32Array(analyser.frequencyBinCount);
    let lastAnalysis = -Infinity;
    const loop = (): void => {
      // Das Spektrum ändert sich zwischen zwei Bildern kaum. Rund alle 40 ms messen, dazwischen nur anzeigen.
      const now = this.deps.now();
      if (now - lastAnalysis >= 40) {
        lastAnalysis = now;
        analyser.getFloatFrequencyData(db);
        const readings = analyzeSpectrum(
          db,
          c.sampleRate,
          analyser.fftSize,
          this.getFreqs(),
        );
        this.state = smoothStrings(this.state, readings, now);
      }
      this.onFrame(this.state);
      this.raf = this.deps.requestFrame(loop);
    };
    loop();
  }

  stop(): void {
    this.state = [];
    this.leave();
  }
}
