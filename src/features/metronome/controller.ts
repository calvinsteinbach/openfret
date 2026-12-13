/** Metronom: Ablauf zwischen Einstellungen, Klangquelle und Speicher. Kennt kein DOM; alles Äußere wird übergeben. */
import {
  accentsOf,
  createSettings,
  engineConfig,
  reduce,
  type Action,
  type EngineConfig,
  type SavedMetronome,
  type Settings,
} from "./model";
import { registerTap } from "./tap";

/** Der Teil der Klangquelle (Metronome in src/audio), den der Ablauf braucht. */
export interface MetronomeEngine extends Partial<EngineConfig> {
  running: boolean;
  bpm: number;
  volume?: number;
  out?: { gain: { value: number } } | null;
  start(): void;
  stop(): void;
  ensureOut(): void;
  click(time: number, level: number): void;
}

export interface ControllerDeps {
  engine: MetronomeEngine;
  /** liefert den gespeicherten Stand */
  load(): SavedMetronome;
  save(patch: {
    metro: Settings;
    bpm: number;
    beats: number;
    sub: number;
  }): void;
  audioClock: { unlock(): void; now(): number };
  keepAwake(on: boolean): void;
  now(): number;
}

export function createController({
  engine,
  load,
  save,
  audioClock,
  keepAwake,
  now,
}: ControllerDeps) {
  let ms = createSettings(load());
  let taps: number[] = [];
  const persist = (): void =>
    save({ metro: ms, bpm: ms.bpm, beats: ms.num, sub: ms.sub });
  const applyVolume = (): void => {
    engine.volume = ms.volume;
    if (engine.out) engine.out.gain.value = ms.volume;
  };

  /** Die Einstellungen an die Klangquelle übergeben. Das Tempo nur, solange sie nicht läuft: sonst bestimmt es der Trainer. */
  function apply(): void {
    Object.assign(engine, engineConfig(ms));
    if (!engine.running) engine.bpm = ms.bpm;
    if (engine.out) engine.out.gain.value = ms.volume;
  }
  /** Eine Änderung anwenden, speichern und an die Klangquelle weitergeben. Gibt die neuen Einstellungen zurück. */
  function dispatch(action: Action): Settings {
    ms = reduce(ms, action);
    persist();
    if (action.type === "bpm")
      engine.bpm = ms.bpm; // wirkt auch während des Spielens sofort
    else if (action.type === "volume") applyVolume();
    else apply();
    return ms;
  }
  /** Start oder Stopp. Gibt zurück, ob es danach läuft. */
  function toggleRun(): boolean {
    if (engine.running) {
      engine.stop();
      engine.bpm = ms.bpm;
      keepAwake(false);
      return false;
    }
    audioClock.unlock();
    apply();
    engine.bpm = ms.bpm;
    engine.start();
    keepAwake(true);
    return true;
  }
  /** Ein Tipper. Ab dem zweiten wird das Tempo gesetzt; gibt es zurück, sonst null. */
  function tap(): number | null {
    const r = registerTap(taps, now());
    taps = r.taps;
    return r.bpm === null ? null : dispatch({ type: "bpm", value: r.bpm }).bpm;
  }
  /** Den gewählten Klang einmal anspielen */
  function previewSound(): void {
    audioClock.unlock();
    engine.ensureOut();
    engine.click(audioClock.now() + 0.02, 3);
  }
  return {
    settings: () => ms,
    accents: () => accentsOf(ms),
    running: () => engine.running,
    apply,
    dispatch,
    toggleRun,
    tap,
    previewSound,
  };
}
export type MetronomeController = ReturnType<typeof createController>;
