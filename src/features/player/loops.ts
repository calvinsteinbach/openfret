/**
 * Loop-Bedienung wie am DJ-Pult: IN, OUT, Reloop, Auto-Loop, Halbieren und Verdoppeln, dazu Cues und gespeicherte
 * Loops. Die Rechnung steckt in music/rhythm/loop-math, hier wird sie auf Zustand und Wiedergabe angewendet.
 */
import { createId } from "../../core/format";
import type { TrackMeta } from "../../core/types/player";
import type { Grid } from "../../music/rhythm/grid";
import {
  autoLoopRange,
  canLoop,
  computeLoopOut,
  resizedLoopEnd,
  setLoopIn,
  type LoopGrid,
} from "../../music/rhythm/loop-math";
import { currentTrack, type PlayerState } from "./state";

/** Was die Loop-Bedienung von der Wiedergabe braucht. */
export interface LoopEngine {
  cur(): number;
  dur(): number;
  playing(): boolean;
  play(): void;
  seek(t: number): void;
  jump(t: number): void;
  /** Quelle auf geänderte Grenzen umstellen. park entscheidet, ob die Position geparkt wird. */
  loopChanged(park?: (t: number) => boolean): void;
}

export interface TrackData {
  meta(): TrackMeta;
  save(): void | Promise<void>;
}

export interface NotifyAction {
  fn: () => void | Promise<void>;
  [key: string]: unknown;
}
export type Notify = (
  message: string,
  durationMs?: number,
  action?: NotifyAction,
) => void;

export interface LoopControlsDeps {
  state: PlayerState;
  engine: LoopEngine;
  grid: Pick<Grid, "hasGrid" | "snap" | "qnt" | "beatsFrom" | "beatsBetween">;
  data: TrackData;
  notify: Notify;
  /** Deck neu zeichnen. */
  changed(): void;
  newId?: () => string;
}

export function createLoopControls({
  state,
  engine,
  grid,
  data,
  notify,
  changed,
  newId = createId,
}: LoopControlsDeps) {
  const gridInfo = (): LoopGrid =>
    grid.hasGrid()
      ? {
          has: true,
          snap: grid.snap,
          beatsFrom: grid.beatsFrom,
          beatsBetween: grid.beatsBetween,
        }
      : { has: false };
  const ready = (): boolean => canLoop(state.A, state.B);

  const loopIn = (): void => {
    const r = setLoopIn({
      t: grid.qnt(engine.cur()),
      b: state.B,
      loopOn: state.loopOn,
    });
    state.A = r.a;
    state.B = r.b;
    state.loopOn = r.loopOn;
    engine.loopChanged();
    changed();
  };
  const loopOut = (): void => {
    const r = computeLoopOut({
      a: state.A,
      t: engine.cur(),
      quantize: grid.qnt,
      grid: gridInfo(),
    });
    if (r.error !== undefined) return notify(r.error);
    state.B = r.b;
    state.loopOn = true;
    state.rounds = 0;
    engine.jump(state.A ?? 0);
    if (!engine.playing()) engine.play();
    changed();
  };
  const reloop = (): void => {
    if (!ready()) return notify("Erst IN und OUT setzen");
    state.loopOn = !state.loopOn;
    state.rounds = 0;
    engine.loopChanged(
      (t) => state.loopOn && (t < (state.A ?? 0) || t >= (state.B ?? Infinity)),
    );
    changed();
  };
  const autoLoop = (n: number): void => {
    const r = autoLoopRange({
      t: engine.cur(),
      n,
      dur: engine.dur(),
      grid: gridInfo(),
    });
    state.A = r.a;
    state.B = r.b;
    state.loopOn = true;
    state.rounds = 0;
    engine.loopChanged((t) => t < r.a || t >= r.b);
    if (!engine.playing()) engine.play();
    changed();
  };
  const resize = (factor: number): void => {
    if (state.A == null || state.B == null || !ready()) return;
    const b = resizedLoopEnd({
      a: state.A,
      b: state.B,
      factor,
      dur: engine.dur(),
      grid: gridInfo(),
    });
    state.B = b;
    engine.loopChanged((t) => t >= b);
    changed();
  };
  /** IN oder OUT per Ziehen an die Marke gesetzt. Die Ansicht ruft das während des Ziehens auf. */
  const setMarkers = ({
    a,
    b,
  }: {
    a: number | null;
    b: number | null;
  }): void => {
    state.A = a;
    state.B = b;
  };
  /** Ziehen beendet: die laufende Quelle auf die neuen Grenzen umstellen. */
  const markersSettled = (): void => {
    engine.loopChanged();
    changed();
  };

  // ---------- Cues: tippen = setzen oder springen, halten = löschen ----------
  const setCue = (i: number): void => {
    data.meta().cues[i] = engine.cur();
    void data.save();
    changed();
  };
  const clearCue = (i: number): void => {
    if (data.meta().cues[i] == null) return;
    data.meta().cues[i] = null;
    void data.save();
    changed();
  };
  const jumpToCue = (i: number): void => {
    engine.seek(data.meta().cues[i] ?? 0);
    if (!engine.playing()) engine.play();
  };
  const cueIsSet = (i: number): boolean => data.meta().cues[i] != null;

  // ---------- Gespeicherte Loops ----------
  /** Den aktuellen Loop unter einem Namen speichern. */
  const saveLoop = async (name: string): Promise<void> => {
    state.loops.push({
      id: newId(),
      name,
      a: state.A,
      b: state.B,
      file: currentTrack(state).id,
    });
    await data.save();
    changed();
    notify("Loop gespeichert");
  };
  const recallLoop = (id: string): void => {
    const l = state.loops.find((x) => x.id === id);
    if (!l) return;
    state.A = l.a;
    state.B = l.b;
    state.loopOn = true;
    state.rounds = 0;
    engine.seek(state.A ?? 0);
    if (!engine.playing()) engine.play();
    changed();
  };
  /** Löschen mit Rückgängig-Knopf. */
  const deleteLoop = async (id: string): Promise<void> => {
    const l = state.loops.find((x) => x.id === id);
    if (!l) return;
    state.loops = state.loops.filter((x) => x !== l);
    await data.save();
    changed();
    notify(`Loop „${l.name}“ gelöscht`, 6000, {
      fn: async () => {
        state.loops.push(l);
        await data.save();
        changed();
      },
    });
  };

  return {
    ready,
    loopIn,
    loopOut,
    reloop,
    autoLoop,
    resize,
    setMarkers,
    markersSettled,
    setCue,
    clearCue,
    jumpToCue,
    cueIsSet,
    saveLoop,
    recallLoop,
    deleteLoop,
  };
}

export type LoopControls = ReturnType<typeof createLoopControls>;
