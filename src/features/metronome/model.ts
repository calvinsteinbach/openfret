/**
 * Metronom: Einstellungen und ihre Regeln als reine Funktionen (kein DOM, kein Audio, keine Zeit).
 * reduce() liefert immer ein neues Objekt.
 */
import { defaultAccents, meterInfo } from "../../music/rhythm/meter";

/** Tempo-Trainer: alle `every` Takte um `step` BPM bis `target` */
export interface Trainer {
  on: boolean;
  step: number;
  every: number;
  target: number;
}
/** Stumme Takte: `play` Takte spielen, dann `mute` Takte schweigen */
export interface Mute {
  on: boolean;
  play: number;
  mute: number;
}
export interface Settings {
  bpm: number;
  num: number;
  den: number;
  groups: number[] | null;
  acc: Record<string, number[]>;
  sub: number;
  swing: boolean;
  sound: string;
  volume: number;
  countIn: number;
  trainer: Trainer;
  mute: Mute;
}
/** Gespeicherter Stand der App: ältere Stände kennen nur bpm, beats und sub. */
export interface SavedMetronome {
  bpm: number;
  beats?: number;
  sub?: number;
  metro?: Partial<Settings>;
}

export const BPM_MIN = 20;
export const BPM_MAX = 300;
export const ACCENT_NAMES = ["stumm", "schwach", "mittel", "stark"] as const;
/** Vorgeschlagene Taktarten (Zähler, Nenner) */
export const SIGNATURES: readonly (readonly [number, number])[] = [
  [2, 4],
  [3, 4],
  [4, 4],
  [5, 4],
  [6, 4],
  [7, 4],
  [2, 2],
  [3, 2],
  [4, 2],
  [3, 8],
  [5, 8],
  [6, 8],
  [7, 8],
  [9, 8],
  [11, 8],
  [12, 8],
  [6, 16],
  [9, 16],
];
export const MAX_BEATS = 24;
export const DEFAULTS: Settings = {
  bpm: 90,
  num: 4,
  den: 4,
  groups: null,
  acc: {},
  sub: 1,
  swing: false,
  sound: "click",
  volume: 0.8,
  countIn: 0,
  trainer: { on: false, step: 2, every: 4, target: 140 },
  mute: { on: false, play: 2, mute: 1 },
};

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));
export const clampBpm = (v: number): number =>
  clamp(Math.round(v), BPM_MIN, BPM_MAX);

/** Einstellungen aus dem gespeicherten Stand der App aufbauen. */
export function createSettings(saved: SavedMetronome): Settings {
  const m = saved.metro ?? {};
  return {
    ...DEFAULTS,
    bpm: saved.bpm,
    num: saved.beats || 4,
    sub: saved.sub || 1,
    ...m,
    acc: { ...(m.acc ?? {}) },
    trainer: { ...DEFAULTS.trainer, ...(m.trainer ?? {}) },
    mute: { ...DEFAULTS.mute, ...(m.mute ?? {}) },
  };
}

/** Schlaggruppen der Taktart: die gewählten, solange sie zur Taktlänge passen, sonst die Standardgruppen */
export function groupsOf(ms: Settings): readonly number[] {
  const g = ms.groups;
  return g && g.reduce((x, y) => x + y, 0) === ms.num
    ? g
    : meterInfo(ms.num, ms.den).groups;
}
/** Schlüssel, unter dem die Betonungen zu dieser Taktart und Gruppierung gemerkt werden */
export const accentKey = (ms: Settings): string =>
  `${ms.num}/${ms.den}:${groupsOf(ms).join("+")}`;
/** Betonung je Schlag (0 stumm bis 3 stark): die gemerkte, sonst die Standardbetonung */
export function accentsOf(ms: Settings): number[] {
  const a = ms.acc[accentKey(ms)];
  return a && a.length === ms.num
    ? a
    : defaultAccents(ms.num, ms.den, groupsOf(ms));
}

/** Einstellung der Klangquelle (Metronome in src/audio) */
export interface EngineConfig {
  num: number;
  den: number;
  groups: readonly number[];
  accents: number[];
  sub: number;
  swing: boolean;
  sound: string;
  volume: number;
  countIn: number;
  trainer: Trainer;
  mute: Mute;
}
export function engineConfig(ms: Settings): EngineConfig {
  return {
    num: ms.num,
    den: ms.den,
    groups: groupsOf(ms),
    accents: accentsOf(ms),
    sub: ms.swing ? 2 : ms.sub,
    swing: ms.swing,
    sound: ms.sound,
    volume: ms.volume,
    countIn: ms.countIn,
    trainer: { ...ms.trainer },
    mute: { ...ms.mute },
  };
}

type Dir = 1 | -1;
/** Stepper: Schrittweite je Klick und Wertebereich */
const STEPPERS: Record<string, (s: Settings, dir: Dir) => Settings> = {
  // 0 BPM Schritt wäre sinnlos: überspringen
  trs: (s, dir) => ({
    ...s,
    trainer: {
      ...s.trainer,
      step: clamp(s.trainer.step + dir, -20, 20) || dir,
    },
  }),
  tre: (s, dir) => ({
    ...s,
    trainer: { ...s.trainer, every: clamp(s.trainer.every + dir, 1, 32) },
  }),
  trt: (s, dir) => ({
    ...s,
    trainer: {
      ...s.trainer,
      target: clamp(s.trainer.target + dir * 5, BPM_MIN, BPM_MAX),
    },
  }),
  mup: (s, dir) => ({
    ...s,
    mute: { ...s.mute, play: clamp(s.mute.play + dir, 1, 16) },
  }),
  mum: (s, dir) => ({
    ...s,
    mute: { ...s.mute, mute: clamp(s.mute.mute + dir, 1, 16) },
  }),
};

export type Action =
  | { type: "bpm"; value: number }
  | { type: "accent"; index: number }
  | { type: "groups"; groups: number[] }
  | { type: "subdivision"; value: number | "sw" }
  | { type: "countIn"; value: number }
  | { type: "signature"; num: number; den: number }
  | { type: "beats"; delta: number }
  | { type: "toggleTrainer" }
  | { type: "toggleMute" }
  | { type: "step"; id: string; dir: Dir }
  | { type: "sound"; value: string }
  | { type: "volume"; value: number };

/** Eine Änderung anwenden. */
export function reduce(ms: Settings, action: Action): Settings {
  switch (action.type) {
    case "bpm":
      return { ...ms, bpm: clampBpm(action.value) };
    case "accent": {
      const a = [...accentsOf(ms)];
      a[action.index] = ((a[action.index] ?? 0) + 1) % 4;
      return { ...ms, acc: { ...ms.acc, [accentKey(ms)]: a } };
    }
    case "groups":
      return { ...ms, groups: action.groups };
    case "subdivision":
      return action.value === "sw"
        ? { ...ms, swing: true }
        : { ...ms, swing: false, sub: action.value };
    case "countIn":
      return { ...ms, countIn: action.value };
    case "signature":
      return { ...ms, num: action.num, den: action.den, groups: null };
    case "beats":
      return {
        ...ms,
        num: clamp(ms.num + action.delta, 1, MAX_BEATS),
        groups: null,
      };
    case "toggleTrainer": {
      const on = !ms.trainer.on; // beim Einschalten ein sinnvolles Ziel über dem aktuellen Tempo vorschlagen
      return {
        ...ms,
        trainer: {
          ...ms.trainer,
          on,
          target:
            on && ms.trainer.target <= ms.bpm
              ? Math.min(BPM_MAX, ms.bpm + 30)
              : ms.trainer.target,
        },
      };
    }
    case "toggleMute":
      return { ...ms, mute: { ...ms.mute, on: !ms.mute.on } };
    case "step": {
      const f = STEPPERS[action.id];
      if (!f) throw new RangeError("Unbekannter Stepper: " + action.id);
      return f(ms, action.dir);
    }
    case "sound":
      return { ...ms, sound: action.value };
    case "volume":
      return { ...ms, volume: action.value };
    default:
      throw new RangeError(
        "Unbekannte Änderung: " + (action as { type: string }).type,
      );
  }
}
