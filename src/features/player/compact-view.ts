/** Kompakte Leiste unten: Abspielen, Spur und Tempo wählen, Position ziehen, Looper öffnen. */
import { fmtTime } from "../../core/format";
import { $, $opt, I } from "../../ui";
import { compactHtml } from "./html";
import type { PlayerState } from "./state";

/** Was die Leiste von der Wiedergabe braucht. */
export interface CompactEngine {
  playing(): boolean;
  cur(): number;
  dur(): number;
  toggle(): void;
  seek(t: number): void;
  setRate(rate: number): void;
}

export interface CompactViewDeps {
  el: HTMLElement;
  state: PlayerState;
  engine: CompactEngine;
  actions: { loadTrack(): void; openDeck(): void };
}

export function createCompactView({
  el,
  state,
  engine,
  actions,
}: CompactViewDeps) {
  const draw = (): void => {
    el.innerHTML = compactHtml({
      title: (state.song as { title?: string }).title ?? "",
      tracks: state.tracks.map((t) => ({ name: t.name ?? "" })),
      idx: state.idx,
      playing: engine.playing(),
      loopOn: state.loopOn,
      rate: state.rate,
      cur: engine.cur(),
      dur: engine.dur(),
    });
    $("#pp").onclick = engine.toggle;
    const tsel = $opt<HTMLSelectElement>("#tsel");
    if (tsel)
      tsel.onchange = (e) => {
        state.idx = +(e.target as HTMLSelectElement).value;
        actions.loadTrack();
      };
    $("#lo").onclick = actions.openDeck;
    $<HTMLSelectElement>("#rt").onchange = (e) => {
      state.train = false;
      engine.setRate(+(e.target as HTMLSelectElement).value);
    };
    $<HTMLInputElement>("#sk").oninput = (e) => {
      engine.seek(+(e.target as HTMLInputElement).value);
    };
  };
  /** Abspielen- oder Pause-Symbol nachführen. */
  const syncPlay = (): void => {
    const p = $opt("#pp");
    if (p) p.innerHTML = engine.playing() ? I.pause : I.play;
  };
  /** Das Tempo wurde gesetzt: Auswahl nachführen oder neu zeichnen, wenn der Wert noch nicht in der Liste steht. */
  const syncRate = (): void => {
    const rt = $opt<HTMLSelectElement>("#rt");
    if (!rt) return;
    if (![...rt.options].some((o) => +o.value === state.rate)) draw();
    else rt.value = String(state.rate);
  };
  /** Die Länge der Spur ist bekannt geworden. */
  const syncDuration = (): void => {
    const sk = $opt<HTMLInputElement>("#sk");
    if (sk) sk.max = String(engine.dur());
    const d = $opt("#dur");
    if (d) d.textContent = fmtTime(engine.dur());
  };
  /** Einmal pro Bild: Zeit und Positionsregler. */
  const update = (t: number): void => {
    const c = $opt("#cur");
    if (c) c.textContent = fmtTime(t);
    const sk = $opt<HTMLInputElement>("#sk");
    if (sk && document.activeElement !== sk) sk.value = String(t);
  };
  return { draw, syncPlay, syncRate, syncDuration, update };
}
export type CompactView = ReturnType<typeof createCompactView>;
