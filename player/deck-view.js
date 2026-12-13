// Das Deck: Vollbild-Ansicht mit Wellenform, Transport, Loop-Pult, Cues, Tempo, Grid und gespeicherten Loops.
// Aus dem Zustand entsteht ein View-Model (html.js macht daraus das HTML), danach werden die Knöpfe mit den Steuerungen verbunden.
import { mb, MODELS, nnRemove } from '../nn.js?v=81';
import { settings } from '../store.js?v=81';
import { $, $$, I, save } from '../ui.js?v=81';
import { pal, paintOverview, paintZoom } from '../waveform.js?v=81';
import { bpmLabel, ft, loopInfo } from './format.js?v=81';
import { deckHtml, gridSheetHtml } from './html.js?v=81';
import { dragMarker, pickMarker } from './loop-math.js?v=81';

/**
 * @param {{state: import('./state.js').PlayerState, engine: object, grid: object, data: object, loops: object, gridActions: object,
 *   detection: object, notify:(msg:string)=>void, actions:{loadTrack:()=>void, closed:()=>void}, quantOn:()=>boolean}} o
 */
export function createDeckView({ state, engine, grid, data, loops, gridActions, detection, notify, actions, quantOn }) {
  let deck = null;         // das Element des Decks, solange es offen ist
  let gridOpen = false;    // Grid-Blatt aufgeklappt
  let gridDrag = false;    // Ziehen in der Wellenform verschiebt das Grid
  let lastPaint = 0;
  const q = sel => $(sel, deck);
  const all = sel => $$(sel, deck);
  const loopInfoText = () => loopInfo({ a: state.A, b: state.B, beat: grid.beat(), loopOn: state.loopOn, rounds: state.rounds });

  // ---------- View-Models ----------
  const selectedModel = () => settings.get().nnModel || 'final0';
  const sheetModel = () => {
    const m = data.meta(), sel = selectedModel(), have = !!state.nnHave[sel], busy = state.nnBusy;
    return {
      hasGrid: grid.hasGrid(), dynamic: grid.dyn(), beatCount: m.beats ? m.beats.length : 0, bpm: m.bpm, drag: gridDrag, quant: quantOn(),
      models: Object.entries(MODELS).map(([key, v]) => ({ key, label: v.label, size: mb(v.bytes), have: !!state.nnHave[key], selected: key === sel })),
      busy: !!busy, percent: busy ? Math.round(busy.p * 100) : 0, have,
      status: busy ? `${busy.stage} ${Math.round(busy.p * 100)} %` : have ? 'Bereit, die Erkennung läuft auf dem Gerät' : 'Dieses neuronale Netz ist noch nicht geladen',
      note: MODELS[sel].note,
    };
  };
  const deckModel = () => {
    const m = data.meta(), t = engine.cur(), colors = pal().cues;
    return {
      tracks: state.tracks, idx: state.idx, showHint: !settings.get().deckHint,
      curText: ft(t), remText: ft(engine.dur() - t), loopInfo: loopInfoText(),
      loopOn: state.loopOn, hasIn: state.A != null, hasOut: state.B != null, canLoop: loops.ready(), playing: engine.playing(),
      unit: grid.beat() ? 'Beats' : 'Sek.',
      cues: m.cues.map((c, i) => ({ set: c != null, text: c != null ? ft(c) : '', color: colors[i] })),
      rate: state.rate, train: state.train, gap: state.gap,
      bpmText: grid.hasGrid() ? m.bpm.toFixed(1) : '·',
      bpmLabel: bpmLabel({ auto: m.auto, running: !!(state.nnBusy && state.nnBusy.kind === 'run') }),
      gridOpen, gridSheet: gridOpen ? gridSheetHtml(sheetModel()) : '',
      loops: data.loops().map(l => ({ id: l.id, name: l.name, aText: ft(l.a) })),
    };
  };

  // ---------- Zeichnen ----------
  const paint = () => {
    if (!deck) return;
    const v = { t: engine.cur(), A: state.A, B: state.B, peaks: state.peaks, zoom: state.zoom, dur: engine.dur(), cues: data.meta().cues, gridLines: grid.gridLines };
    paintZoom(deck, v); paintOverview(deck, v);
  };
  /** Anzeigen nachführen, ohne das Deck neu aufzubauen (Tempo, Loop-Info, Abspielen). */
  const sync = () => {
    if (!deck) return;
    const set = (sel, fn) => { const e = q(sel); if (e) fn(e); };
    set('#r1', e => e.textContent = (state.rate * 100).toFixed(0) + ' %'); set('#rg', e => e.value = state.rate);
    set('.dk-li', e => { e.textContent = loopInfoText(); e.classList.toggle('hot', state.loopOn); }); set('#pl', e => e.innerHTML = engine.playing() ? I.pause : I.play);
  };
  /** Einmal pro Bild: Wellenform (höchstens alle 30 ms) und Zeitanzeigen. */
  const update = t => {
    if (!deck) return;
    if (!lastPaint || performance.now() - lastPaint > 30) { paint(); lastPaint = performance.now(); }
    const tm = q('#dt'); if (tm) tm.textContent = ft(t);
    const rm = q('#dr'); if (rm) rm.textContent = '−' + ft(engine.dur() - t);
  };
  /** Nur Fortschrittsbalken und -text der neuronalen Erkennung. */
  const progress = () => {
    if (!deck || !state.nnBusy) return;
    const bar = q('#nnp'), tx = q('#nnt'), pct = Math.round(state.nnBusy.p * 100);
    if (bar) bar.style.width = pct + '%';
    if (tx) tx.textContent = `${state.nnBusy.stage} ${pct} %`;
  };
  const render = () => {
    if (!deck) return;
    deck.innerHTML = deckHtml(deckModel());
    bindHeader(); bindTransport(); bindLoopPad(); bindGrid(); bindCues(); bindSavedLoops(); bindWaveforms();
    paint();
  };

  // ---------- Öffnen und Schließen ----------
  const open = () => {
    if (deck) return;
    deck = document.createElement('div'); deck.className = 'deck'; document.body.appendChild(deck); document.body.classList.add('deck-open');
    render();
  };
  const close = () => {
    if (deck) { deck.remove(); deck = null; }
    document.body.classList.remove('deck-open');
    actions.closed();
  };
  const isOpen = () => !!deck;

  // ---------- Bedienung ----------
  function bindHeader() {
    if (q('#hx')) q('#hx').onclick = () => { save({ deckHint: true }); render(); };
    q('#dx').onclick = close;
    if (q('#dsel')) q('#dsel').onchange = e => { state.idx = +e.target.value; actions.loadTrack(); render(); };
  }
  function bindTransport() {
    q('#pl').onclick = () => { engine.toggle(); sync(); };
    q('#cue').onclick = () => engine.seek(state.loopOn && loops.ready() ? state.A : 0);
    q('#bk5').onclick = () => engine.seek(engine.cur() - 5); q('#fw5').onclick = () => engine.seek(engine.cur() + 5);
    q('#zi').onclick = () => { state.zoom = Math.max(2, state.zoom / 1.6); }; q('#zo').onclick = () => { state.zoom = Math.min(40, state.zoom * 1.6); };
  }
  function bindLoopPad() {
    q('#in').onclick = loops.loopIn; q('#out').onclick = loops.loopOut; q('#rl').onclick = loops.reloop;
    q('#hf').onclick = () => loops.resize(0.5); q('#dbl').onclick = () => loops.resize(2);
    all('[data-al]').forEach(x => x.onclick = () => loops.autoLoop(+x.dataset.al));
    q('#rg').oninput = e => { state.train = false; engine.setRate(+e.target.value); };
    q('#r1').onclick = () => { state.train = false; engine.setRate(1); };
    q('#tr').onclick = () => { state.train = !state.train; if (state.train && state.rate >= 1) { engine.setRate(0.7); notify('Training startet bei 70 %'); } render(); };
    q('#gp').onchange = e => { state.gap = +e.target.value; };
  }
  function bindGrid() {
    q('#tap').onclick = gridActions.tap;
    q('#grid').onclick = gridActions.oneHere;
    q('#gedit').onclick = () => { gridOpen = !gridOpen; render(); };
    if (gridOpen) bindGridSheet();
  }
  function bindGridSheet() {
    q('#gx').onclick = () => { gridOpen = false; gridDrag = false; render(); };
    all('[data-bpm]').forEach(x => x.onclick = () => gridActions.nudgeBpm(+x.dataset.bpm));
    all('[data-sh]').forEach(x => x.onclick = () => gridActions.shift(+x.dataset.sh));
    q('#gh').onclick = () => gridActions.scaleBpm(0.5); q('#gd').onclick = () => gridActions.scaleBpm(2);
    q('#tap2').onclick = gridActions.tap;
    q('#gb').onclick = gridActions.beatHere; q('#g1').onclick = gridActions.oneHereInSheet;
    q('#gdrag').onclick = () => { gridDrag = !gridDrag; render(); if (gridDrag) notify('In der Wellenform ziehen verschiebt das Grid'); };
    q('#gcl').onclick = () => detection.reanalyse(gridActions.reset);
    q('#gdel').onclick = gridActions.clear;
    q('#gq').onclick = () => { save({ quant: !quantOn() }); render(); };
    all('[data-nm]').forEach(x => x.onclick = () => { save({ nnModel: x.dataset.nm }); render(); });
    if (q('#nnl')) q('#nnl').onclick = () => detection.download(selectedModel());
    if (q('#nnr')) q('#nnr').onclick = () => detection.runNn(selectedModel());
    if (q('#nnd')) q('#nnd').onclick = async () => {
      const id = selectedModel();
      if (!confirm(`${MODELS[id].label} vom Gerät löschen? Du kannst es später neu laden.`)) return;
      await nnRemove(id); state.nnHave[id] = false; render();
    };
    if (q('#nnc')) q('#nnc').onclick = () => state.nnBusy && state.nnBusy.cancel();
  }
  function bindCues() { // tippen = setzen oder springen, halten = löschen
    all('[data-cue]').forEach(x => {
      const i = +x.dataset.cue; let timer = null, long = false;
      x.onpointerdown = () => { long = false; timer = setTimeout(() => { long = true; loops.clearCue(i); }, 600); };
      x.onpointerup = x.onpointerleave = x.onpointercancel = () => clearTimeout(timer);
      x.onclick = () => { if (long) return; if (loops.cueIsSet(i)) loops.jumpToCue(i); else loops.setCue(i); };
    });
  }
  function bindSavedLoops() {
    q('#sv').onclick = async () => {
      if (!loops.ready()) return notify('Erst IN und OUT setzen');
      const name = (prompt('Name für diesen Loop', `Loop ${data.loops().length + 1}`) || '').trim(); if (!name) return;
      await loops.saveLoop(name);
    };
    all('[data-l]').forEach(x => x.onclick = () => loops.recallLoop(x.dataset.l));
    all('[data-x]').forEach(x => x.onclick = () => loops.deleteLoop(x.dataset.x));
  }
  function bindWaveforms() {
    // Zoom-Wellenform: ziehen = spulen, Loop-Marken nahe am Finger = verschieben (beim Grid-Ziehen: das Grid)
    const wz = q('#wz'); let drag = null;
    const pxPerSec = () => wz.getBoundingClientRect().width / state.zoom;
    const timeAt = e => { const r = wz.getBoundingClientRect(); return engine.cur() + (e.clientX - r.left - r.width / 2) / pxPerSec(); };
    wz.style.touchAction = 'none'; wz.classList.toggle('grid-drag', gridDrag);
    wz.onpointerdown = e => {
      wz.setPointerCapture(e.pointerId);
      if (gridDrag) { drag = { k: 'grid', x: e.clientX, snap: gridActions.snapshot() }; return; }
      const kind = pickMarker({ t: timeAt(e), a: state.A, b: state.B, pxPerSec: pxPerSec() });
      drag = kind ? { k: kind } : { k: 'scrub', x: e.clientX, t0: engine.cur() };
    };
    wz.onpointermove = e => {
      if (!drag) return;
      if (drag.k === 'grid') gridActions.dragFrom(drag.snap, (e.clientX - drag.x) / pxPerSec());
      else if (drag.k === 'scrub') engine.seek(drag.t0 - (e.clientX - drag.x) / pxPerSec());
      else loops.setMarkers(dragMarker({ kind: drag.k, t: grid.qnt(timeAt(e)), a: state.A, b: state.B, dur: engine.dur() }));
    };
    wz.onpointerup = wz.onpointercancel = () => {
      const k = drag && drag.k; drag = null;
      if (k === 'grid') gridActions.dragEnded(); else if (k === 'A' || k === 'B') loops.markersSettled();
    };
    // Übersicht: tippen oder ziehen springt
    const wo = q('#wo'); let down = false;
    const seekTo = e => { const r = wo.getBoundingClientRect(); engine.seek((e.clientX - r.left) / r.width * engine.dur()); };
    wo.style.touchAction = 'none';
    wo.onpointerdown = e => { down = true; wo.setPointerCapture(e.pointerId); seekTo(e); };
    wo.onpointermove = e => { if (down) seekTo(e); };
    wo.onpointerup = wo.onpointercancel = () => { down = false; };
  }

  return { open, close, isOpen, render, sync, update, paint, progress };
}
