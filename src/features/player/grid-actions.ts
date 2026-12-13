/** Beat-Grid bearbeiten: Tempo tippen, verschieben, halbieren, verdoppeln, Taktanfang setzen, löschen. Speichert jede Änderung. */
import type { TrackMeta } from "../../core/types/player";
import type { Grid } from "../../music/rhythm/grid";
import { beatsPerBar } from "../../music/rhythm/grid";
import { tapTempo } from "../../music/rhythm/loop-math";
import { markEdited } from "./format";
import type { PlayerState } from "./state";

export interface GridSnapshot {
  off: number;
  beats: number[] | undefined;
  downs: number[] | undefined;
}

export interface GridActionsDeps {
  state: PlayerState;
  engine: { cur(): number };
  grid: Grid;
  data: { meta(): TrackMeta; save(): void | Promise<void> };
  notify(message: string): void;
  /** Deck neu zeichnen. */
  changed(): void;
  /** Zeitquelle in ms (für Tests austauschbar). */
  now?: () => number;
}

export function createGridActions({
  state,
  engine,
  grid,
  data,
  notify,
  changed,
  now = () => performance.now(),
}: GridActionsDeps) {
  let taps: number[] = [];
  const commit = (): void => {
    void data.save();
    changed();
  };
  const requireGrid = (): boolean => {
    if (grid.hasGrid()) return true;
    notify("Erst ein Grid setzen (TAP oder Erkennung)");
    return false;
  };

  /** Tempo antippen. Ab dem zweiten Tap gilt der Mittelwert, nach über zwei Sekunden Pause beginnt es neu. */
  const tap = (): void => {
    const r = tapTempo({ taps, now: now() });
    taps = r.taps;
    if (r.bpm == null) return notify("Weiter im Takt tippen");
    const had = grid.hasGrid();
    grid.fitConst();
    const t = engine.cur();
    const m = data.meta();
    m.bpm = r.bpm;
    m.auto = false;
    if (!had) m.off = t;
    commit();
  };
  /** Das Tempo um delta BPM ändern, die Grid-Linie am Abspielkopf bleibt stehen. */
  const nudgeBpm = (delta: number): void => {
    const m = data.meta();
    if (!grid.hasGrid()) {
      m.bpm = 120;
      m.off = engine.cur();
    }
    grid.fitConst();
    grid.setBpmKeep(m.bpm + delta);
    commit();
  };
  const scaleBpm = (factor: number): void => {
    if (!requireGrid()) return;
    grid.fitConst();
    grid.setBpmKeep(data.meta().bpm * factor);
    commit();
  };
  /** Schläge pro Takt ändern. Bei dynamischem Grid werden die Taktanfänge ab dem ersten neu gesetzt. */
  const setBeatsPerBar = (n: number): void => {
    if (!requireGrid()) return;
    const m = data.meta();
    const bpb = Math.round(n);
    if (bpb < 2 || bpb > 12) return;
    if (bpb === 4) Reflect.deleteProperty(m, "bpb");
    else m.bpb = bpb;
    if (grid.dyn() && m.beats) {
      const first = m.downs?.[0];
      const i0 =
        first === undefined
          ? 0
          : Math.max(
              0,
              m.beats.findIndex((x) => Math.abs(x - first) < 0.002),
            );
      m.downs = m.beats
        .filter((_, i) => (((i - i0) % bpb) + bpb) % bpb === 0)
        .map(grid.r3);
    }
    m.auto = markEdited(m.auto);
    notify(`Takt: ${bpb}/4`);
    commit();
  };
  /** Das ganze Grid um ms Millisekunden verschieben. */
  const shift = (ms: number): void => {
    if (!requireGrid()) return;
    grid.shiftGrid(ms / 1000);
    const m = data.meta();
    m.auto = markEdited(m.auto);
    commit();
  };
  /** Die nächste Grid-Linie auf die aktuelle Stelle ziehen. */
  const beatHere = (): void => {
    if (!requireGrid()) return;
    grid.shiftGrid(engine.cur() - grid.snap(engine.cur()));
    commit();
  };
  const setDownbeat = (): void => {
    const m = data.meta();
    const sn = grid.snap(engine.cur());
    if (grid.dyn() && m.beats) {
      const i0 = m.beats.findIndex((x) => x === sn);
      const n = beatsPerBar(m);
      m.downs = m.beats
        .filter((_, i) => (((i - i0) % n) + n) % n === 0)
        .map(grid.r3);
    } else m.off = sn;
    notify(`Taktanfang gesetzt (${beatsPerBar(m)}/4)`);
    commit();
  };
  /** Den nächsten Beat zur Eins machen. Aus dem Deck: ohne Grid der Hinweis aufs Tippen oder Erkennen. */
  const oneHere = (): void => {
    if (!grid.hasGrid()) return notify("Erst BPM tippen (TAP) oder erkennen");
    setDownbeat();
  };
  /** Dasselbe aus dem Grid-Blatt: dort lautet der Hinweis ohne Grid anders. */
  const oneHereInSheet = (): void => {
    if (requireGrid()) setDownbeat();
  };
  const reset = (): void => {
    const m = data.meta();
    delete m.beats;
    delete m.downs;
    m.bpm = 0;
    m.off = 0;
    m.auto = false;
  };
  const clear = (): void => {
    reset();
    state.beatMsg = "";
    commit();
  };
  /** Beim Ziehen in der Wellenform: das Grid aus dem Zustand beim Anfassen heraus um dt Sekunden verschieben. */
  const dragFrom = (snapshot: GridSnapshot, dt: number): void => {
    const m = data.meta();
    Object.assign(m, {
      off: snapshot.off,
      beats: snapshot.beats,
      downs: snapshot.downs,
    });
    if (!snapshot.beats) {
      delete m.beats;
      delete m.downs;
    }
    grid.shiftGrid(dt);
  };
  const snapshot = (): GridSnapshot => {
    const m = data.meta();
    return { off: m.off, beats: m.beats, downs: m.downs };
  };
  const dragEnded = (): void => {
    const m = data.meta();
    m.auto = markEdited(m.auto);
    void data.save();
    changed();
  };

  return {
    tap,
    nudgeBpm,
    scaleBpm,
    shift,
    setBeatsPerBar,
    beatHere,
    oneHere,
    oneHereInSheet,
    clear,
    reset,
    snapshot,
    dragFrom,
    dragEnded,
  };
}

export type GridActions = ReturnType<typeof createGridActions>;
