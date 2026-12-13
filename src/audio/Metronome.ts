/**
 * Taktgeber mit Vorausplanung auf der Audiozeit: alle 25 ms werden die Klicks der nächsten 120 ms auf dem
 * Audio-Kontext eingeplant. So bleibt der Takt auch dann stabil, wenn die Oberfläche kurz ruckelt.
 */
import { defaultAccents, meterInfo } from "../music/rhythm/meter";
import type { SoundName } from "../music/rhythm/meter";
import type { AudioContextProvider } from "./context";

export interface MetronomeTrainer {
  on: boolean;
  /** Schritt in BPM, negativ = langsamer. */
  step: number;
  /** Nach so vielen Takten wird das Tempo geändert. */
  every: number;
  target: number;
}

export interface MetronomeMute {
  on: boolean;
  /** So viele Takte hörbar … */
  play: number;
  /** … dann so viele stumm. */
  mute: number;
}

export interface BeatInfo {
  bar: number;
  counting: boolean;
  muted: boolean;
  level: number;
}

export interface MetronomeTimers {
  setTimeout(handler: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Vorausschau und Takt der Planungsschleife. */
const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;

export class Metronome {
  onBeat: ((pulse: number, info: BeatInfo) => void) | null = null;
  onBar: ((bar: number, counting: boolean) => void) | null = null;
  onBpm: ((bpm: number) => void) | null = null;

  bpm = 90;
  num = 4;
  den = 4;
  groups: number[] | null = null;
  accents: number[] | null = null;
  sub = 1;
  swing = false;
  sound: SoundName = "click";
  volume = 0.8;
  countIn = 0;
  trainer: MetronomeTrainer = { on: false, step: 2, every: 4, target: 140 };
  mute: MetronomeMute = { on: false, play: 2, mute: 1 };
  running = false;

  private timer: unknown = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private keep: OscillatorNode | null = null;
  private bar = 0;
  private pulse = 0;
  private subIdx = 0;
  private next = 0;

  constructor(
    private readonly audio: Pick<AudioContextProvider, "ac">,
    private readonly timers: MetronomeTimers = {
      setTimeout: (h, ms) => setTimeout(h, ms),
      clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    },
  ) {}

  private ensureOut(): GainNode {
    const c = this.audio.ac();
    if (!this.out) {
      this.out = c.createGain();
      this.out.connect(c.destination);
    }
    this.out.gain.value = Math.max(0, Math.min(1, this.volume));
    if (!this.noise) {
      const buffer = c.createBuffer(
        1,
        Math.floor(c.sampleRate * 0.12),
        c.sampleRate,
      );
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    return this.out;
  }

  /** Ein Klick zur Audiozeit `time`. level: 3 stark, 2 mittel, 1 schwach, 0 Unterteilung. */
  click(time: number, level: number): void {
    const out = this.out ?? this.ensureOut();
    const c = this.audio.ac();
    const v = [0.22, 0.5, 0.72, 1][level] ?? 1;
    const pick = <T>(values: readonly T[]): T =>
      values[level] ?? (values[0] as T);
    const g = c.createGain();
    g.connect(out);
    const tone = (
      f: number,
      dur: number,
      vol: number,
      type: OscillatorType,
    ): void => {
      const o = c.createOscillator();
      const gg = c.createGain();
      o.type = type;
      o.frequency.value = f;
      gg.gain.setValueAtTime(0, time);
      gg.gain.linearRampToValueAtTime(vol, time + 0.001);
      gg.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      o.connect(gg).connect(g);
      o.start(time);
      o.stop(time + dur + 0.02);
    };
    switch (this.sound) {
      case "hat": {
        const s = c.createBufferSource();
        const hp = c.createBiquadFilter();
        const gg = c.createGain();
        s.buffer = this.noise;
        hp.type = "highpass";
        hp.frequency.value = level === 3 ? 5500 : 7500;
        gg.gain.setValueAtTime(0, time);
        gg.gain.linearRampToValueAtTime(0.8 * v, time + 0.0015);
        gg.gain.exponentialRampToValueAtTime(
          0.0001,
          time + (level === 3 ? 0.09 : 0.035),
        );
        s.connect(hp).connect(gg).connect(g);
        s.start(time);
        s.stop(time + 0.11);
        break;
      }
      case "wood":
        tone(pick([800, 1000, 1250, 1600]), 0.07, 0.85 * v, "triangle");
        break;
      case "bell": {
        const f = pick([1046, 1319, 1568, 2093]);
        tone(f, 0.3, 0.5 * v, "sine");
        tone(f * 2.76, 0.18, 0.2 * v, "sine");
        break;
      }
      case "sine":
        tone(pick([660, 800, 990, 1320]), 0.09, 0.8 * v, "sine");
        break;
      default:
        tone(pick([800, 1000, 1320, 1760]), 0.05, 0.35 * v, "square");
    }
  }

  start(): void {
    if (this.running) return;
    const c = this.audio.ac();
    this.ensureOut();
    this.running = true;
    // Stiller Dauerton: hält den Audio-Ausgang auf dem iPhone wach, sonst wird der erste Klick nach einem stummen
    // Takt leiser oder später.
    try {
      const keep = c.createOscillator();
      const kg = c.createGain();
      kg.gain.value = 0.00002;
      keep.frequency.value = 40;
      keep.connect(kg).connect(c.destination);
      keep.start();
      this.keep = keep;
    } catch {
      /* der Takt läuft auch ohne Wachhalteton */
    }
    this.bar = 0;
    this.pulse = 0;
    this.subIdx = 0;
    this.next = c.currentTime + 0.1;
    this.look();
  }

  stop(): void {
    this.running = false;
    this.timers.clearTimeout(this.timer);
    try {
      if (this.keep) {
        this.keep.stop();
        this.keep.disconnect();
        this.keep = null;
      }
    } catch {
      /* schon gestoppt */
    }
  }

  private look = (): void => {
    if (!this.running) return;
    const c = this.audio.ac();
    while (this.next < c.currentTime + LOOKAHEAD_S) {
      const n = this.num;
      const info = meterInfo(n, this.den);
      const acc =
        this.accents && this.accents.length === n
          ? this.accents
          : defaultAccents(n, this.den, this.groups);
      const counting = this.bar < this.countIn;
      const rb = this.bar - this.countIn;
      const m = this.mute;
      const muted = !counting && m.on && rb % (m.play + m.mute) >= m.play;
      const at = this.next;
      const delay = Math.max(0, (at - c.currentTime) * 1000);
      if (this.subIdx === 0) {
        if (this.pulse === 0) {
          const t = this.trainer;
          if (!counting && t.on && rb > 0 && rb % t.every === 0) {
            const nb =
              t.step >= 0
                ? Math.min(t.target, this.bpm + t.step)
                : Math.max(t.target, this.bpm + t.step);
            if (nb !== this.bpm) {
              this.bpm = nb;
              this.later(delay, () => this.onBpm?.(nb));
            }
          }
          this.later(delay, () => this.onBar?.(rb, counting));
        }
        const level = acc[this.pulse] ?? 0;
        if (!muted && level > 0) this.click(at, level);
        const p = this.pulse;
        const beat: BeatInfo = { bar: rb, counting, muted, level };
        this.later(delay, () => this.onBeat?.(p, beat));
      } else if (!muted) this.click(at, 0);
      const pulseSec = 60 / this.bpm / info.perBeat;
      const subs = this.swing ? 2 : this.sub;
      this.next += this.swing
        ? this.subIdx === 0
          ? (pulseSec * 2) / 3
          : pulseSec / 3
        : pulseSec / subs;
      this.subIdx++;
      if (this.subIdx >= subs) {
        this.subIdx = 0;
        this.pulse++;
        if (this.pulse >= n) {
          this.pulse = 0;
          this.bar++;
        }
      }
    }
    this.timer = this.timers.setTimeout(this.look, TICK_MS);
  };

  /** Rückruf zur Anzeige im richtigen Moment, nur solange der Takt läuft. */
  private later(delayMs: number, fn: () => void): void {
    this.timers.setTimeout(() => {
      if (this.running) fn();
    }, delayMs);
  }
}
