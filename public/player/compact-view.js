// Kompakte Leiste unten: Abspielen, Spur und Tempo wählen, Position ziehen, Looper öffnen.
import { $, I } from '../ui.js';
import { fmtTime } from '../bundle/core.js';
import { compactHtml } from './html.js';

/**
 * @param {{el:HTMLElement, state: import('../../src/features/player/state').PlayerState, engine: object, actions:{loadTrack:()=>void, openDeck:()=>void}}} o
 */
export function createCompactView({ el, state, engine, actions }) {
  const draw = () => {
    el.innerHTML = compactHtml({
      title: state.song.title, tracks: state.tracks, idx: state.idx, playing: engine.playing(), loopOn: state.loopOn,
      rate: state.rate, cur: engine.cur(), dur: engine.dur(),
    });
    $('#pp').onclick = engine.toggle;
    if ($('#tsel')) $('#tsel').onchange = e => { state.idx = +e.target.value; actions.loadTrack(); };
    $('#lo').onclick = actions.openDeck;
    $('#rt').onchange = e => { state.train = false; engine.setRate(+e.target.value); };
    $('#sk').oninput = e => { engine.seek(+e.target.value); };
  };
  /** Abspielen- oder Pause-Symbol nachführen. */
  const syncPlay = () => { const p = $('#pp'); if (p) p.innerHTML = engine.playing() ? I.pause : I.play; };
  /** Das Tempo wurde gesetzt: Auswahl nachführen oder neu zeichnen, wenn der Wert noch nicht in der Liste steht. */
  const syncRate = () => {
    const rt = $('#rt'); if (!rt) return;
    if (![...rt.options].some(o => +o.value === state.rate)) draw(); else rt.value = state.rate;
  };
  /** Die Länge der Spur ist bekannt geworden. */
  const syncDuration = () => { const sk = $('#sk'); if (sk) sk.max = engine.dur(); const d = $('#dur'); if (d) d.textContent = fmtTime(engine.dur()); };
  /** Einmal pro Bild: Zeit und Positionsregler. */
  const update = t => {
    const c = $('#cur'); if (c) c.textContent = fmtTime(t);
    const sk = $('#sk'); if (sk && document.activeElement !== sk) sk.value = t;
  };
  return { draw, syncPlay, syncRate, syncDuration, update };
}
