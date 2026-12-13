// Beat-Grid bearbeiten: Tempo tippen, verschieben, halbieren, verdoppeln, Taktanfang setzen, löschen. Speichert jede Änderung.
import { markEdited } from './format.js?v=81';
import { tapTempo } from './loop-math.js?v=81';

/**
 * @param {{state: import('./state.js').PlayerState, engine: object, grid: object, data: object,
 *   notify:(msg:string)=>void, changed:()=>void, now?:()=>number}} o  now = Zeitquelle in ms (für Tests austauschbar)
 */
export function createGridActions({ state, engine, grid, data, notify, changed, now = () => performance.now() }) {
  let taps = [];
  const commit = () => { data.save(); changed(); };
  const requireGrid = () => { if (grid.hasGrid()) return true; notify('Erst ein Grid setzen (TAP oder Erkennung)'); return false; };

  /** Tempo antippen. Ab dem zweiten Tap gilt der Mittelwert, nach über zwei Sekunden Pause beginnt es neu. */
  const tap = () => {
    const r = tapTempo({ taps, now: now() }); taps = r.taps;
    if (r.bpm == null) return notify('Weiter im Takt tippen');
    const had = grid.hasGrid(); grid.fitConst(); const t = engine.cur();
    const m = data.meta(); m.bpm = r.bpm; m.auto = false; if (!had) m.off = t;
    commit();
  };
  /** Das Tempo um delta BPM ändern, die Grid-Linie am Abspielkopf bleibt stehen. */
  const nudgeBpm = delta => {
    const m = data.meta(); if (!grid.hasGrid()) { m.bpm = 120; m.off = engine.cur(); }
    grid.fitConst(); grid.setBpmKeep(m.bpm + delta); commit();
  };
  const scaleBpm = factor => { if (!requireGrid()) return; grid.fitConst(); grid.setBpmKeep(data.meta().bpm * factor); commit(); };
  /** Das ganze Grid um ms Millisekunden verschieben. */
  const shift = ms => { if (!requireGrid()) return; grid.shiftGrid(ms / 1000); const m = data.meta(); m.auto = markEdited(m.auto); commit(); };
  /** Die nächste Grid-Linie auf die aktuelle Stelle ziehen. */
  const beatHere = () => { if (!requireGrid()) return; grid.shiftGrid(engine.cur() - grid.snap(engine.cur())); commit(); };
  const setDownbeat = () => {
    const m = data.meta(), sn = grid.snap(engine.cur());
    if (grid.dyn()) { const bs = m.beats, i0 = bs.findIndex(x => x === sn); m.downs = bs.filter((_, i) => ((i - i0) % 4 + 4) % 4 === 0).map(grid.r3); } else m.off = sn;
    notify('Taktanfang gesetzt (4/4)'); commit();
  };
  /** Den nächsten Beat zur Eins (Taktanfang) machen. Aus dem Deck: ohne Grid der Hinweis aufs Tippen oder Erkennen. */
  const oneHere = () => { if (!grid.hasGrid()) return notify('Erst BPM tippen (TAP) oder erkennen'); setDownbeat(); };
  /** Dasselbe aus dem Grid-Blatt: dort lautet der Hinweis ohne Grid anders. */
  const oneHereInSheet = () => { if (requireGrid()) setDownbeat(); };
  const reset = () => { const m = data.meta(); delete m.beats; delete m.downs; m.bpm = 0; m.off = 0; m.auto = false; };
  const clear = () => { reset(); state.beatMsg = ''; commit(); };
  /** Beim Ziehen in der Wellenform: das Grid aus dem Zustand beim Anfassen heraus um dt Sekunden verschieben. */
  const dragFrom = (snapshot, dt) => {
    const m = data.meta(); Object.assign(m, { off: snapshot.off, beats: snapshot.beats, downs: snapshot.downs });
    if (!snapshot.beats) { delete m.beats; delete m.downs; }
    grid.shiftGrid(dt);
  };
  const snapshot = () => { const m = data.meta(); return { off: m.off, beats: m.beats, downs: m.downs }; };
  const dragEnded = () => { const m = data.meta(); m.auto = markEdited(m.auto); data.save(); changed(); };

  return { tap, nudgeBpm, scaleBpm, shift, beatHere, oneHere, oneHereInSheet, clear, reset, snapshot, dragFrom, dragEnded };
}
