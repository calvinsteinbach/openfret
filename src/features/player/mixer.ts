/**
 * Mixer für getrennte Spuren: Lautstärke, Stumm und Solo je Spur (Schlagzeug, Bass, Andere, Gesang). Aus den Einstellungen
 * wird eine Mischung gerechnet und als Quelle des Players eingesetzt (Position und Spielzustand bleiben). Dadurch gelten
 * Tempo, Loop, Grid und Training unverändert auch für die Mischung.
 */
import { currentTrack, type PlayerState, type StemSet } from "./state";

export const MIX_KEYS = ["drums", "bass", "other", "vocals"] as const;
export type MixKey = (typeof MIX_KEYS)[number];

export interface MixLevel {
  /** 0 bis 1,5 */
  gain: number;
  mute: boolean;
  solo: boolean;
}
export type MixState = Record<MixKey, MixLevel>;
export type Stereo = [Float32Array, Float32Array];

export const defaultMix = (): MixState => ({
  drums: { gain: 1, mute: false, solo: false },
  bass: { gain: 1, mute: false, solo: false },
  other: { gain: 1, mute: false, solo: false },
  vocals: { gain: 1, mute: false, solo: false },
});

/** Wirksame Lautstärke je Spur: Solo (falls eines gesetzt ist) und Stumm berücksichtigt. */
export function effectiveGains(mix: MixState): Record<MixKey, number> {
  const anySolo = MIX_KEYS.some((k) => mix[k].solo);
  const out = {} as Record<MixKey, number>;
  for (const k of MIX_KEYS) {
    const l = mix[k];
    const audible = anySolo ? l.solo && !l.mute : !l.mute;
    out[k] = audible ? Math.max(0, Math.min(1.5, l.gain)) : 0;
  }
  return out;
}

/** Die Spuren mit ihrer Lautstärke addieren. Spuren mit Lautstärke 0 werden übersprungen. */
export function mixStems(
  stems: Record<MixKey, Stereo>,
  gains: Record<MixKey, number>,
): Stereo {
  const n = stems.drums[0].length;
  const out: Stereo = [new Float32Array(n), new Float32Array(n)];
  for (const k of MIX_KEYS) {
    const g = gains[k];
    if (g <= 0) continue;
    for (let c = 0; c < 2; c++) {
      const dst = out[c as 0 | 1];
      const src = stems[k][c as 0 | 1];
      for (let i = 0; i < n; i++) dst[i] = (dst[i] ?? 0) + (src[i] ?? 0) * g;
    }
  }
  return out;
}

/** Die Trennung, zu der die gewählte Spur gehört (als Quelle oder als getrennte Spur). */
export function setFor(state: PlayerState): StemSet | null {
  const id = currentTrack(state).id;
  return (
    state.stemSets.find(
      (s) => s.source === id || MIX_KEYS.some((k) => s[k] === id),
    ) ?? null
  );
}

export interface MixerDeps {
  state: PlayerState;
  /** Spur als Stereo bei 44,1 kHz dekodieren */
  decode(blob: Blob): Promise<Stereo>;
  /** Mischung als Quelle einsetzen oder (null) die ursprüngliche Spur wiederherstellen */
  apply(mix: Stereo | null): Promise<void>;
  changed(): void;
  notify(message: string, ms?: number): void;
  /** Längste Spur in Sekunden, für die der Mixer angeboten wird (Arbeitsspeicher) */
  maxSeconds: number;
  duration(): number;
  /** Wartezeit, bevor nach einer Änderung neu gemischt wird (ms) */
  delay?: number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
}

export function createMixer(deps: MixerDeps) {
  const { state } = deps;
  let mix = defaultMix();
  let loaded: Record<MixKey, Stereo> | null = null;
  let active = false;
  let busy = false;
  let timer: unknown = null;
  let pending = false;
  const st = deps.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
  const clear =
    deps.clearTimeout ??
    ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));

  const available = (): boolean => !!setFor(state);
  const tooLong = (): boolean => deps.duration() > deps.maxSeconds;
  const isActive = (): boolean => active;
  const levels = (): MixState => mix;

  const render = async (): Promise<void> => {
    if (!loaded) return;
    if (busy) {
      pending = true;
      return;
    }
    busy = true;
    try {
      await deps.apply(mixStems(loaded, effectiveGains(mix)));
    } finally {
      busy = false;
    }
    if (pending) {
      pending = false;
      await render();
    }
  };

  /** Mixer einschalten: die vier Spuren laden und mischen. */
  const enable = async (): Promise<boolean> => {
    const set = setFor(state);
    if (!set || active) return active;
    if (tooLong()) {
      deps.notify(
        `Der Mixer ist für Spuren bis ${Math.round(deps.maxSeconds / 60)} Minuten gedacht (Arbeitsspeicher).`,
        5000,
      );
      return false;
    }
    try {
      const entries = await Promise.all(
        MIX_KEYS.map(async (k) => {
          const blob = state.tracks.find((t) => t.id === set[k])?.blob;
          if (!blob) throw new Error("Spur fehlt");
          return [k, await deps.decode(blob)] as const;
        }),
      );
      loaded = Object.fromEntries(entries) as Record<MixKey, Stereo>;
    } catch (e) {
      loaded = null;
      deps.notify(
        "Mixer konnte nicht starten: " +
          (e instanceof Error ? e.message : String(e)),
        5000,
      );
      return false;
    }
    active = true;
    deps.changed();
    await render();
    return true;
  };

  /** Mixer ausschalten: ursprüngliche Spur wieder einsetzen, Speicher freigeben. */
  const disable = async (restore = true): Promise<void> => {
    if (timer) clear(timer);
    timer = null;
    pending = false;
    const was = active;
    active = false;
    loaded = null;
    mix = defaultMix();
    if (was && restore) await deps.apply(null);
    deps.changed();
  };

  /** Ein Regler hat sich geändert: kurz warten (Regler ziehen) und dann neu mischen. */
  const schedule = (): void => {
    if (!active) return;
    if (timer) clear(timer);
    timer = st(() => {
      timer = null;
      void render();
    }, deps.delay ?? 250);
  };
  const setGain = (k: MixKey, gain: number): void => {
    mix[k].gain = Math.max(0, Math.min(1.5, gain));
    schedule();
  };
  const toggleMute = (k: MixKey): void => {
    mix[k].mute = !mix[k].mute;
    schedule();
  };
  const toggleSolo = (k: MixKey): void => {
    mix[k].solo = !mix[k].solo;
    schedule();
  };
  const reset = (): void => {
    mix = defaultMix();
    schedule();
  };

  return {
    available,
    tooLong,
    isActive,
    levels,
    enable,
    disable,
    setGain,
    toggleMute,
    toggleSolo,
    reset,
  };
}
export type Mixer = ReturnType<typeof createMixer>;
